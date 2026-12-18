// Percentages use hundredths of one percent; amounts stay in whole tomans.
export function percentPoints(value: string): number | null {
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value.trim())) return null
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0 || number > 100) return null
  return Math.round(number * 100)
}

export function shareAmount(amount: number, points: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(points) || points < 0)
    return 0
  return Number(BigInt(amount) * BigInt(points) / 10000n)
}
