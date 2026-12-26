import { describe, expect, it } from "vitest"
import { generateShareToken, isValidShareToken, SHARE_TOKEN_PATTERN } from "../lib/share"

describe("generateShareToken", () => {
  it("16進32文字のトークンを作る", () => {
    const token = generateShareToken()
    expect(token).toMatch(SHARE_TOKEN_PATTERN)
    expect(token).toHaveLength(32)
  })

  it("呼ぶたびに違うトークンを作る", () => {
    const tokens = new Set(Array.from({ length: 20 }, () => generateShareToken()))
    expect(tokens.size).toBe(20)
  })
})

describe("isValidShareToken", () => {
  it("生成したトークンを受け付ける", () => {
    expect(isValidShareToken(generateShareToken())).toBe(true)
  })

  it("形式が違う値は拒否する", () => {
    expect(isValidShareToken("")).toBe(false)
    expect(isValidShareToken("abc")).toBe(false)
    expect(isValidShareToken("a".repeat(31))).toBe(false)
    expect(isValidShareToken("a".repeat(33))).toBe(false)
    expect(isValidShareToken("A".repeat(32))).toBe(false)
    expect(isValidShareToken("g".repeat(32))).toBe(false)
    expect(isValidShareToken("../../cats/abc")).toBe(false)
    expect(isValidShareToken(null)).toBe(false)
    expect(isValidShareToken(undefined)).toBe(false)
    expect(isValidShareToken(123)).toBe(false)
  })
})
