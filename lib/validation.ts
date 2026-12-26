export const LIMITS = {
  catName: 50,
  breed: 50,
  note: 200,
  weightMaxKg: 20,
} as const

/** 体重として妥当か（0 より大きく、上限以下） */
export function isValidWeight(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= LIMITS.weightMaxKg
}
