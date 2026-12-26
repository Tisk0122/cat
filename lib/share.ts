// 共有トークンの生成と検証（128 ビットの乱数 / 16 進 32 文字）

export const SHARE_TOKEN_PATTERN = /^[a-f0-9]{32}$/

/** 推測できない共有トークンを作る */
export function generateShareToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

/** 共有 URL のトークンとして正しい形式か */
export function isValidShareToken(value: unknown): value is string {
  return typeof value === "string" && SHARE_TOKEN_PATTERN.test(value)
}
