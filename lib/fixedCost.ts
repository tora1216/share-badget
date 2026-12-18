import type { Entry } from '../app/types'

// 固定費としてマークされた支出かどうか(fixedCostIdは繰り返しのまとまりを表すidとして使う)
export function isFixedCostEntry(entry: Entry): boolean {
  return Boolean(entry.fixedCostId)
}

// 「この月は追加しない」と決めた固定費の繰り返し(fixedCostId)を、月("YYYY-MM")ごとに記録したもの(ルームで共有)
export type FixedCostSkips = Record<string, string[]>

export const monthKeyOf = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`

// "YYYY-MM-DD" または "YYYY-MM" を、月の通し番号(年*12+月)にする
const monthIndexOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

// 指定した年月(monthは0始まり)に追加すべき固定費の候補(コピー元)。
// 繰り返し(fixedCostId)ごとに、その月より前で一番新しい支出を見て、周期(毎月・2か月ごとなど)どおりなら候補にする。
// その月に既に同じ繰り返しがあるものと、その月は追加しないと決めたものは除く
export function getFixedCostCopyCandidates(entries: Entry[], year: number, month: number, skips: FixedCostSkips = {}): Entry[] {
  const targetKey = monthKeyOf(year, month)
  const targetIndex = year * 12 + month
  const skipped = new Set(skips[targetKey] ?? [])
  const latestBySeries = new Map<string, Entry>()
  const inTarget = new Set<string>()
  for (const e of entries) {
    if (!isFixedCostEntry(e) || e.type !== 'expense') continue
    const series = e.fixedCostId!
    if (e.date.startsWith(targetKey)) { inTarget.add(series); continue }
    if (monthIndexOf(e.date) > targetIndex) continue
    const latest = latestBySeries.get(series)
    if (!latest || e.date > latest.date) latestBySeries.set(series, e)
  }
  return [...latestBySeries.entries()]
    .filter(([series, latest]) =>
      !inTarget.has(series) && !skipped.has(series) &&
      targetIndex - monthIndexOf(latest.date) === (latest.fixedCostCycle ?? 1))
    .map(([, latest]) => latest)
    .sort((a, b) => a.date.slice(8).localeCompare(b.date.slice(8)))
}

// コピー元の固定費から、指定した年月の支出を作る。日付は同じ日(月末を超える場合はその月の末日)。
// 金額が毎回変わる固定費は金額未入力(0円)で作り、割り勘の負担額も0にする
export function buildFixedCostCopy(src: Entry, year: number, month: number, id: string, createdBy?: string): Entry {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const day = Math.min(Number(src.date.slice(8, 10)), daysInMonth)
  const variable = src.fixedCostVariableAmount === true
  return {
    ...src,
    id,
    date: `${monthKeyOf(year, month)}-${String(day).padStart(2, '0')}`,
    amount: variable ? 0 : src.amount,
    warikanSplits: variable && src.warikanSplits
      ? Object.fromEntries(Object.keys(src.warikanSplits).map(m => [m, 0]))
      : src.warikanSplits,
    warikanSettled: src.warikan ? false : undefined,
    createdBy,
  }
}
