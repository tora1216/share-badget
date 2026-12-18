import type { Category, Entry } from '../app/types'
import { isInPeriod, type PeriodRange } from './period'

export interface BudgetSummary {
  budget: number // 予算を設定しているカテゴリの予算の合計
  spent: number // そのカテゴリで期間内に使った金額
  remaining: number // 残り(マイナスなら超過)
  usedRatio: number // 使った割合(0〜、1を超えたら超過)
  daysLeft: number | null // 今日を含む残り日数(今日が期間外なら null)
  dailyAllowance: number | null // 残りを残り日数で割った1日あたりの目安(超過時・期間外は null)
}

const DAY_MS = 24 * 60 * 60 * 1000

// 精算期間の予算の使い具合。予算を設定していないカテゴリの支出は比べようがないので含めない。
// 予算が1つも設定されていなければ null
export function getBudgetSummary(categories: Category[], entries: Entry[], period: PeriodRange, today: string): BudgetSummary | null {
  const budgeted = categories.filter(c => c.type === 'expense' && c.monthlyBudget != null && c.monthlyBudget > 0)
  if (budgeted.length === 0) return null
  const budgetedIds = new Set(budgeted.map(c => c.id))
  const budget = budgeted.reduce((s, c) => s + (c.monthlyBudget ?? 0), 0)
  const spent = entries
    .filter(e => e.type === 'expense' && budgetedIds.has(e.categoryId) && isInPeriod(e.date, period))
    .reduce((s, e) => s + e.amount, 0)
  const remaining = budget - spent
  const daysLeft = isInPeriod(today, period)
    ? Math.round((Date.parse(`${period.end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS) + 1
    : null
  return {
    budget,
    spent,
    remaining,
    usedRatio: spent / budget,
    daysLeft,
    dailyAllowance: daysLeft && remaining > 0 ? Math.floor(remaining / daysLeft) : null,
  }
}
