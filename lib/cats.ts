import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from "firebase/firestore"
import { db } from "./firebase"
import type { CatData, WeightRecord } from "./types"

/** 最新の体重を猫ドキュメントへ保存する（一覧の表示とリアルタイム更新用） */
export async function refreshCatLatestWeight(catId: string): Promise<void> {
  const weightsRef = collection(db, "weights")
  const q = query(weightsRef, where("catId", "==", catId), orderBy("date", "desc"), limit(1))
  const snapshot = await getDocs(q)

  if (snapshot.empty) {
    await updateDoc(doc(db, "cats", catId), { lastWeight: null, lastWeightDate: null })
    return
  }

  const latest = snapshot.docs[0].data()
  await updateDoc(doc(db, "cats", catId), {
    lastWeight: typeof latest.weight === "number" ? latest.weight : null,
    lastWeightDate: latest.date ?? null,
  })
}

/** 旧データ（lastWeight が未設定）の最新体重を1回だけ取得する */
export async function fetchLatestWeight(catId: string): Promise<{ weight: number; date: WeightRecord["date"] } | null> {
  const weightsRef = collection(db, "weights")
  const q = query(weightsRef, where("catId", "==", catId), orderBy("date", "desc"), limit(1))
  const snapshot = await getDocs(q)
  if (snapshot.empty) return null
  const data = snapshot.docs[0].data()
  if (typeof data.weight !== "number" || !data.date) return null
  return { weight: data.weight, date: data.date }
}

/** 共有ページに出す公開情報（オーナー情報や共同編集者は含めない） */
export interface ShareSnapshot {
  catName: string
  breed: string | null
  targetWeight: number | null
}

export function buildShareSnapshot(cat: {
  name?: string | null
  breed?: string | null
  targetWeight?: number | null
}): ShareSnapshot {
  const name = (cat.name ?? "").trim()
  return {
    catName: (name || "愛猫").slice(0, 50),
    breed: cat.breed ? cat.breed.trim().slice(0, 50) || null : null,
    targetWeight: cat.targetWeight ?? null,
  }
}

/** 共有ドキュメントの公開情報を同期する（無ければ作る） */
export async function syncShareSnapshot(
  shareToken: string | null | undefined,
  catId: string,
  snapshot: ShareSnapshot,
): Promise<void> {
  if (!shareToken) return
  await setDoc(
    doc(db, "shares", shareToken),
    {
      catId,
      ...snapshot,
      updatedAt: Timestamp.now(),
    },
    { merge: true },
  )
}

const BATCH_LIMIT = 400

/** 猫と、その体重記録・共有リンクをまとめて削除する */
export async function deleteCatWithData(cat: Pick<CatData, "id" | "shareToken">): Promise<void> {
  const weightsRef = collection(db, "weights")
  const snapshot = await getDocs(query(weightsRef, where("catId", "==", cat.id)))

  for (let i = 0; i < snapshot.docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const weightDoc of snapshot.docs.slice(i, i + BATCH_LIMIT)) {
      batch.delete(weightDoc.ref)
    }
    await batch.commit()
  }

  const finalBatch = writeBatch(db)
  if (cat.shareToken) {
    finalBatch.delete(doc(db, "shares", cat.shareToken))
  }
  finalBatch.delete(doc(db, "cats", cat.id))
  await finalBatch.commit()
}
