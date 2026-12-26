import { GoogleGenerativeAI } from "@google/generative-ai"
import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"

const dateSchema = z.union([
  z
    .object({
      seconds: z.number().finite(),
      nanoseconds: z.number().finite().optional(),
    })
    .passthrough(),
  z.string().min(1).max(64),
  z.number().finite(),
])

const weightItemSchema = z.object({
  weight: z.number().finite().min(0).max(30),
  date: dateSchema,
})

const catDataSchema = z.object({
  name: z.string().trim().min(1).max(50),
  breed: z.string().max(50).nullable().optional(),
  gender: z.enum(["male", "female"]).nullable().optional(),
  birthDate: z.string().max(10).nullable().optional(),
  isNeutered: z.boolean().nullable().optional(),
  targetWeight: z.number().finite().min(0).max(30).nullable().optional(),
})

const requestSchema = z.object({
  weights: z.array(weightItemSchema).min(1).max(500),
  catData: catDataSchema,
})

// 同一ユーザーの過剰な呼び出しを防ぐ簡易レート制限（インスタンスごと）
const WINDOW_MS = 10 * 60 * 1000
const MAX_REQUESTS_PER_WINDOW = 10
const requestHistory = new Map<string, number[]>()

function isRateLimited(uid: string): boolean {
  const now = Date.now()
  const recent = (requestHistory.get(uid) ?? []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    requestHistory.set(uid, recent)
    return true
  }
  recent.push(now)
  requestHistory.set(uid, recent)

  if (requestHistory.size > 5000) {
    for (const [key, times] of requestHistory) {
      if (times.every((time) => now - time >= WINDOW_MS)) {
        requestHistory.delete(key)
      }
    }
  }
  return false
}

function toDate(value: z.infer<typeof dateSchema>): Date | null {
  if (typeof value === "object") {
    return new Date(value.seconds * 1000)
  }
  if (typeof value === "number") {
    return new Date(value)
  }
  return new Date(value)
}

async function verifyIdToken(idToken: string): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  if (!apiKey) return null

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      },
    )
    if (!response.ok) return null

    const data = (await response.json()) as { users?: Array<{ localId?: string }> }
    const uid = data.users?.[0]?.localId
    return typeof uid === "string" ? uid : null
  } catch (error) {
    console.error("Error verifying ID token:", error)
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
      return NextResponse.json({ error: "サーバーの設定が不足しています" }, { status: 500 })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: "AI 分析の設定がされていません" }, { status: 500 })
    }

    // 認証: ログインユーザーのみ利用できる
    const authHeader = req.headers.get("authorization") ?? ""
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : ""
    if (!idToken) {
      return NextResponse.json({ error: "ログインが必要です" }, { status: 401 })
    }
    const uid = await verifyIdToken(idToken)
    if (!uid) {
      return NextResponse.json({ error: "ログイン情報が確認できません。再度ログインしてください。" }, { status: 401 })
    }

    if (isRateLimited(uid)) {
      return NextResponse.json(
        { error: "AI 分析の回数が上限に達しました。しばらく待ってからお試しください。" },
        { status: 429 },
      )
    }

    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: "入力内容が正しくありません" }, { status: 400 })
    }

    const parsed = requestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "入力内容が正しくありません" }, { status: 400 })
    }

    const { weights, catData } = parsed.data

    const weightsText = weights
      .map((w) => {
        const date = toDate(w.date)
        const label = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("ja-JP") : "日付不明"
        return `${label}: ${w.weight}kg`
      })
      .reverse()
      .join("\n")

    let ageText = "不明"
    if (catData.birthDate) {
      const birth = new Date(catData.birthDate)
      if (!Number.isNaN(birth.getTime())) {
        const now = new Date()
        let years = now.getFullYear() - birth.getFullYear()
        const beforeBirthday =
          now.getMonth() < birth.getMonth() ||
          (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())
        if (beforeBirthday) years -= 1
        ageText = `${Math.max(0, years)}歳`
      }
    }

    const catInfo = `
猫の名前: ${catData.name}
品種: ${catData.breed || "不明"}
性別: ${catData.gender === "male" ? "オス" : catData.gender === "female" ? "メス" : "不明"}
年齢: ${ageText}
避妊去勢: ${catData.isNeutered === true ? "済" : catData.isNeutered === false ? "未" : "不明"}
目標体重: ${catData.targetWeight != null ? `${catData.targetWeight}kg` : "未設定"}
`

    const prompt = `あなたは猫の健康管理のアドバイザーです。
以下の情報を元に、スマホでも読みやすい簡潔で視覚的な健康レポートを作成してください。
これは診断ではなく、飼い主が獣医師に相談する目安となる参考情報です。断定的な診断や治療の指示は書かないでください。

# 猫の情報
${catInfo}

# 体重記録（古い順）
${weightsText}

# 依頼内容
以下の4つのセクションで構成してください。絵文字は一切使用しないでください。
Markdown形式で出力し、表や箇条書きを活用して視覚的に分かりやすくしてください。

1. **現在の状態評価** (体重の変化の傾向)
2. **体形チェックのポイント** (飼い主が自宅で確認すべき点)
3. **具体的なアドバイス** (食事量、運動、生活環境など)
4. **専門家からのメッセージ** (励ましや、獣医師への相談を勧める注意点)

※ 回答は長くなりすぎないよう、要点を絞って簡潔に(スマホ1画面に収まる程度が理想)まとめてください。`

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    })

    const result = await model.generateContent(prompt)
    const analysis = result.response.text()

    if (!analysis) {
      return NextResponse.json({ error: "分析結果を取得できませんでした" }, { status: 502 })
    }

    return NextResponse.json({ analysis })
  } catch (error) {
    console.error("Error analyzing weight:", error)
    return NextResponse.json({ error: "分析に失敗しました。時間をおいてもう一度お試しください。" }, { status: 500 })
  }
}
