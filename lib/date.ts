// 日付はすべて端末のローカル時刻で扱う（UTC ずれを防ぐ）

/** Date を "YYYY-MM-DD"（ローカル時刻）に変換する */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** 今日の "YYYY-MM-DD"（ローカル時刻） */
export function todayLocalString(): string {
  return toLocalDateString(new Date())
}

/** "YYYY-MM-DD" をその日の正午（ローカル時刻）の Date にする */
export function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split("-").map((part) => Number.parseInt(part, 10))
  const date = new Date(year, (month || 1) - 1, day || 1, 12, 0, 0, 0)
  return date
}

/** 指定日の 0:00 と翌日 0:00（ローカル時刻） */
export function getDayRange(value: string): { start: Date; end: Date } {
  const base = parseLocalDate(value)
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0)
  const end = new Date(start.getTime())
  end.setDate(end.getDate() + 1)
  return { start, end }
}

/** 誕生日から満年齢と月数を計算する。未来日や不正な値は null */
export function getAgeParts(birthDate: string, now: Date = new Date()): { years: number; months: number } | null {
  if (!birthDate) return null
  const birth = new Date(birthDate)
  if (Number.isNaN(birth.getTime()) || birth.getTime() > now.getTime()) return null

  let years = now.getFullYear() - birth.getFullYear()
  let months = now.getMonth() - birth.getMonth()
  if (now.getDate() < birth.getDate()) months -= 1
  if (months < 0) {
    years -= 1
    months += 12
  }
  return { years: Math.max(0, years), months: Math.max(0, months) }
}

/** 年齢の表示ラベル（例: 3歳2か月 / 5か月 / 2歳） */
export function getAgeLabel(birthDate: string, now: Date = new Date()): string | null {
  const parts = getAgeParts(birthDate, now)
  if (!parts) return null
  if (parts.years === 0) return `${parts.months}か月`
  if (parts.months === 0) return `${parts.years}歳`
  return `${parts.years}歳${parts.months}か月`
}

/** 指定日から今日までの経過日数（未来日は 0） */
export function daysSince(date: Date, now: Date = new Date()): number {
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.max(0, Math.floor((today - startOfDay) / (1000 * 60 * 60 * 24)))
}

/** 「今日」「昨日」「N日前」のラベル */
export function relativeDateLabel(date: Date, now: Date = new Date()): string {
  const days = daysSince(date, now)
  if (days === 0) return "今日"
  if (days === 1) return "昨日"
  return `${days}日前`
}

/** 体重記録の日付表示 */
export function formatWeightDate(date: Date): string {
  return date.toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}
