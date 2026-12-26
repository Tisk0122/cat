"use client"

import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { collection, doc, getDoc, getDocs, orderBy, query, where } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Cat } from "lucide-react"
import { WeightChart } from "@/components/weight-chart"
import { CatLoader } from "@/components/cat-loader"
import { formatWeightDate } from "@/lib/date"
import { isValidShareToken } from "@/lib/share"
import type { WeightRecord } from "@/lib/types"
import Link from "next/link"

interface SharedCat {
  id: string
  name: string
  breed: string | null
  targetWeight: number | null
}

export default function SharePage() {
  const params = useParams()
  const token = params.token as string

  const [cat, setCat] = useState<SharedCat | null>(null)
  const [weights, setWeights] = useState<WeightRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        // トークンの形式を確認する
        if (!isValidShareToken(token)) {
          if (!cancelled) setError(true)
          return
        }

        // 共有ドキュメントから表示用の公開情報を取得する（ログイン不要）
        const shareSnap = await getDoc(doc(db, "shares", token))
        if (!shareSnap.exists()) {
          if (!cancelled) setError(true)
          return
        }
        const shareData = shareSnap.data()
        const catId = shareData.catId
        if (typeof catId !== "string" || !catId) {
          if (!cancelled) setError(true)
          return
        }
        const catData: SharedCat = {
          id: catId,
          name: typeof shareData.catName === "string" && shareData.catName ? shareData.catName : "愛猫",
          breed: typeof shareData.breed === "string" && shareData.breed ? shareData.breed : null,
          targetWeight: typeof shareData.targetWeight === "number" ? shareData.targetWeight : null,
        }

        // 体重記録を取得する
        const weightsQuery = query(
          collection(db, "weights"),
          where("catId", "==", catId),
          orderBy("date", "desc"),
        )
        const weightsSnapshot = await getDocs(weightsQuery)
        if (cancelled) return

        setCat(catData)
        setWeights(weightsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as WeightRecord))
      } catch (err) {
        console.error("Error loading shared data:", err)
        if (!cancelled) setError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [token])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <CatLoader />
      </div>
    )
  }

  if (error || !cat) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>記録が見つかりません</CardTitle>
            <CardDescription>このURLは無効か、共有が停止された可能性があります</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/" className="text-primary hover:underline">
              ホームに戻る
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center">
            <Link href="/" className="flex items-center gap-2 md:gap-3">
              <div className="p-1.5 bg-primary/10 rounded-lg">
                <Cat className="w-5 h-5 text-primary" aria-hidden="true" />
              </div>
              <span className="text-base sm:text-lg font-bold">猫の体重記録</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="p-2 sm:p-3 bg-primary/10 rounded-lg sm:rounded-xl">
              <Cat className="w-8 h-8 sm:w-10 sm:h-10 text-primary" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold">{cat.name}</h1>
              {cat.breed && <p className="text-base sm:text-lg text-muted-foreground mt-1">{cat.breed}</p>}
              <p className="text-xs sm:text-sm text-muted-foreground mt-2">この記録は共有されています（閲覧のみ）</p>
            </div>
          </div>

          {weights.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>体重の推移</CardTitle>
                <CardDescription>過去の記録をグラフで表示</CardDescription>
              </CardHeader>
              <CardContent>
                <WeightChart weights={weights} targetWeight={cat.targetWeight} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>記録一覧</CardTitle>
              <CardDescription>{weights.length}件の記録</CardDescription>
            </CardHeader>
            <CardContent>
              {weights.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">まだ体重記録がありません</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {weights.map((weight) => (
                    <div
                      key={weight.id}
                      className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-3 sm:p-4 border rounded-lg"
                    >
                      <div>
                        <p className="font-semibold text-base sm:text-lg">{weight.weight.toFixed(2)} kg</p>
                        <p className="text-xs sm:text-sm text-muted-foreground">
                          {formatWeightDate(weight.date.toDate())}
                        </p>
                      </div>
                      {weight.note && (
                        <p className="text-xs sm:text-sm text-muted-foreground mt-1 sm:mt-0 sm:text-right break-words">
                          {weight.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
