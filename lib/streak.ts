// 今日まで何日続けて記録しているか(今日の記録が無ければ0)。日付は "YYYY-MM-DD"
export function getRecordStreak(dates: string[], today: string): number {
  const recorded = new Set(dates)
  const toDate = (s: string) => new Date(`${s}T00:00:00Z`)
  const toStr = (d: Date) => d.toISOString().slice(0, 10)
  let streak = 0
  const cursor = toDate(today)
  while (recorded.has(toStr(cursor))) {
    streak++
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}
