import { describe, expect, it } from "vitest"
import {
  daysSince,
  getAgeLabel,
  getAgeParts,
  getDayRange,
  parseLocalDate,
  relativeDateLabel,
  toLocalDateString,
  todayLocalString,
} from "../lib/date"
import { isValidWeight, LIMITS } from "../lib/validation"

describe("toLocalDateString / parseLocalDate", () => {
  it("ローカル日付を YYYY-MM-DD にする", () => {
    expect(toLocalDateString(new Date(2026, 0, 5))).toBe("2026-01-05")
    expect(toLocalDateString(new Date(2026, 11, 31))).toBe("2026-12-31")
  })

  it("文字列をその日の正午として解釈する", () => {
    const date = parseLocalDate("2026-03-15")
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(2)
    expect(date.getDate()).toBe(15)
    expect(date.getHours()).toBe(12)
  })

  it("今日の文字列は parseLocalDate で往復できる", () => {
    const today = todayLocalString()
    expect(toLocalDateString(parseLocalDate(today))).toBe(today)
  })
})

describe("getDayRange", () => {
  it("同じ日の 0:00 から翌日 0:00 を返す", () => {
    const { start, end } = getDayRange("2026-02-28")
    expect(start.getFullYear()).toBe(2026)
    expect(start.getMonth()).toBe(1)
    expect(start.getDate()).toBe(28)
    expect(start.getHours()).toBe(0)
    expect(end.getDate()).toBe(1)
    expect(end.getMonth()).toBe(2)
    expect(end.getHours()).toBe(0)
  })
})

describe("年齢計算", () => {
  it("誕生日前は 1 歳引く", () => {
    const now = new Date(2026, 11, 26)
    expect(getAgeParts("2025-12-27", now)).toEqual({ years: 0, months: 11 })
    expect(getAgeParts("2025-12-26", now)).toEqual({ years: 1, months: 0 })
  })

  it("ラベルを返す", () => {
    const now = new Date(2026, 5, 10)
    expect(getAgeLabel("2024-03-10", now)).toBe("2歳3か月")
    expect(getAgeLabel("2026-03-10", now)).toBe("3か月")
    expect(getAgeLabel("2023-06-10", now)).toBe("3歳")
  })

  it("未来日や不正な値は null", () => {
    const now = new Date(2026, 5, 10)
    expect(getAgeLabel("2027-01-01", now)).toBeNull()
    expect(getAgeLabel("", now)).toBeNull()
  })
})

describe("daysSince / relativeDateLabel", () => {
  it("未来日は 0 日として扱う", () => {
    const now = new Date(2026, 5, 10)
    expect(daysSince(new Date(2026, 5, 12), now)).toBe(0)
    expect(relativeDateLabel(new Date(2026, 5, 10), now)).toBe("今日")
    expect(relativeDateLabel(new Date(2026, 5, 9), now)).toBe("昨日")
    expect(relativeDateLabel(new Date(2026, 5, 1), now)).toBe("9日前")
  })
})

describe("体重の検証", () => {
  it("範囲内だけ許可する", () => {
    expect(isValidWeight(4.25)).toBe(true)
    expect(isValidWeight(0)).toBe(false)
    expect(isValidWeight(-1)).toBe(false)
    expect(isValidWeight(LIMITS.weightMaxKg + 0.1)).toBe(false)
    expect(isValidWeight(Number.NaN)).toBe(false)
  })
})
