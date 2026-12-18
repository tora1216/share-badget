import { describe, it, expect } from 'vitest'
import type { Category, Entry } from '../app/types'
import { getBudgetSummary } from './budget'

const period = { start: '2026-12-01', end: '2026-12-31' }
const categories: Category[] = [
  { id: 'food', name: '食費', emoji: '🛒', type: 'expense', monthlyBudget: 40000 },
  { id: 'eat', name: '外食', emoji: '🍽️', type: 'expense', monthlyBudget: 20000 },
  { id: 'other', name: 'その他', emoji: '📦', type: 'expense' },
]
let seq = 0
const entry = (categoryId: string, amount: number, date = '2026-12-10'): Entry => ({
  id: String(++seq), date, amount, memo: '', categoryId, type: 'expense',
})

describe('getBudgetSummary', () => {
  it('予算を設定したカテゴリの合計と、そのカテゴリで使った金額を比べる', () => {
    const summary = getBudgetSummary(categories, [entry('food', 10000), entry('eat', 5000), entry('other', 99999)], period, '2026-12-18')
    expect(summary).toMatchObject({ budget: 60000, spent: 15000, remaining: 45000, usedRatio: 0.25 })
  })

  it('期間外の支出は数えない', () => {
    const summary = getBudgetSummary(categories, [entry('food', 10000, '2026-11-30')], period, '2026-12-18')
    expect(summary?.spent).toBe(0)
  })

  it('今日を含む残り日数と、1日あたりの目安を出す', () => {
    const summary = getBudgetSummary(categories, [entry('food', 15000)], period, '2026-12-18')
    expect(summary?.daysLeft).toBe(14) // 18日〜31日
    expect(summary?.dailyAllowance).toBe(Math.floor(45000 / 14))
  })

  it('予算を超えたら残りはマイナスで、1日あたりの目安は出さない', () => {
    const summary = getBudgetSummary(categories, [entry('food', 70000)], period, '2026-12-18')
    expect(summary?.remaining).toBe(-10000)
    expect(summary?.dailyAllowance).toBeNull()
  })

  it('過去の月など今日が期間外なら、残り日数は出さない', () => {
    const summary = getBudgetSummary(categories, [], period, '2027-01-05')
    expect(summary?.daysLeft).toBeNull()
    expect(summary?.dailyAllowance).toBeNull()
  })

  it('予算が1つも無ければ null', () => {
    expect(getBudgetSummary([{ id: 'x', name: 'x', emoji: 'x', type: 'expense' }], [], period, '2026-12-18')).toBeNull()
  })
})
