// 合計をできるだけ均等に整数円で配る
export function splitEqual(total: number, n: number): number[] {
  if (n <= 0) return []
  const base = Math.floor(total / n)
  const remainder = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0))
}

// 比率に応じて整数円で配分し、端数は端数の大きい人から順に上乗せする
export function splitByRatio(total: number, ratios: number[]): number[] {
  const sum = ratios.reduce((a, b) => a + b, 0)
  if (sum <= 0) return ratios.map(() => 0)
  const raw = ratios.map(r => (total * r) / sum)
  const floors = raw.map(Math.floor)
  const remainder = total - floors.reduce((a, b) => a + b, 0)
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)
  const result = [...floors]
  for (let k = 0; k < remainder; k++) result[order[k % order.length].i] += 1
  return result
}

// 割り勘方法に応じてメンバー別の負担額を計算する。
// 「金額指定」は手入力なので計算せず、参加メンバー分だけ直前の入力値を引き継ぐ。比率の未入力は50として扱う
export function computeSplits(
  method: 'equal' | 'ratio' | 'amount',
  total: number,
  participants: string[],
  ratios: Record<string, number>,
  prevSplits: Record<string, number>,
): Record<string, number> {
  if (method === 'amount') {
    return Object.fromEntries(participants.map(m => [m, prevSplits[m] ?? 0]))
  }
  if (participants.length === 0) return {}
  const amounts = method === 'equal'
    ? splitEqual(total, participants.length)
    : splitByRatio(total, participants.map(m => ratios[m] ?? 50))
  return Object.fromEntries(participants.map((m, i) => [m, amounts[i]]))
}

// 比率を保存していなかった頃の支出のために、保存済みの負担額から比率(%、小数1桁)を逆算する
export function deriveRatios(participants: string[], splits: Record<string, number>): Record<string, number> {
  const total = participants.reduce((s, m) => s + (splits[m] ?? 0), 0)
  if (total <= 0) return {}
  return Object.fromEntries(participants.map(m => [m, Math.round(((splits[m] ?? 0) / total) * 1000) / 10]))
}

// 割り勘の負担額が均等でないか(比率・金額指定で偏りを付けたもの)。
// 均等割りでも端数で1円の差は出るので、2円以上の差があるものを「均等でない」とみなす
export function isUnevenSplit(entry: { warikan?: boolean; warikanSplits?: Record<string, number> }): boolean {
  if (!entry.warikan || !entry.warikanSplits) return false
  const shares = Object.values(entry.warikanSplits)
  if (shares.length < 2) return false
  return Math.max(...shares) - Math.min(...shares) > 1
}

// 一覧のラベル用に、各メンバーの負担額を並べる。自分の分を先頭(左)にし、残りは割り勘メンバーの並び順
export function getOrderedSplitShares(entry: { warikanSplits?: Record<string, number> }, me: string): number[] {
  const splits = Object.entries(entry.warikanSplits ?? {})
  const mine = splits.filter(([name]) => name === me)
  const others = splits.filter(([name]) => name !== me)
  return [...mine, ...others].map(([, share]) => share)
}

export interface WarikanEntryLike {
  amount: number
  paidBy?: string
  warikanSplits?: Record<string, number>
}

export interface SettlementTransfer {
  from: string
  to: string
  amount: number
}

// 未精算の割り勘エントリから、誰が誰にいくら払えばよいかを最小送金数で計算する
export function computeSettlementSummary(entries: WarikanEntryLike[]): SettlementTransfer[] {
  const balance: Record<string, number> = {}
  const add = (name: string, delta: number) => {
    balance[name] = (balance[name] ?? 0) + delta
  }

  for (const entry of entries) {
    if (!entry.paidBy || !entry.warikanSplits) continue
    add(entry.paidBy, entry.amount)
    for (const [member, share] of Object.entries(entry.warikanSplits)) {
      add(member, -share)
    }
  }

  const creditors = Object.entries(balance)
    .filter(([, v]) => v > 0)
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
  const debtors = Object.entries(balance)
    .filter(([, v]) => v < 0)
    .map(([name, amount]) => ({ name, amount: -amount }))
    .sort((a, b) => b.amount - a.amount)

  const transfers: SettlementTransfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]
    const amount = Math.min(debtor.amount, creditor.amount)
    if (amount > 0) {
      transfers.push({ from: debtor.name, to: creditor.name, amount })
    }
    debtor.amount -= amount
    creditor.amount -= amount
    if (debtor.amount === 0) i++
    if (creditor.amount === 0) j++
  }
  return transfers
}
