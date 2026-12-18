import { describe, it, expect } from 'vitest'
import type { Entry } from '../app/types'
import { getMemoSuggestions } from './memoSuggestions'

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
let seq = 0
const entry = (memo: string, date: string, fields: Partial<Entry> = {}): Entry => ({
  id: String(++seq), date, amount: 100, memo, categoryId: 'e1', type: 'expense', ...fields,
})

describe('getMemoSuggestions', () => {
  const options = { categoryId: 'e1', fixedCost: false, query: '' }

  it('使った回数が多い順、同数なら最近使った順に最大3件', () => {
    const entries = [
      entry('スーパー', daysAgo(1)), entry('スーパー', daysAgo(2)), entry('スーパー', daysAgo(3)),
      entry('コンビニ', daysAgo(5)), entry('コンビニ', daysAgo(6)),
      entry('八百屋', daysAgo(10)),
      entry('パン屋', daysAgo(2)),
    ]
    expect(getMemoSuggestions(entries, options)).toEqual(['スーパー', 'コンビニ', 'パン屋'])
  })

  it('別のカテゴリ・固定費・半年より前のメモは候補にしない', () => {
    const entries = [
      entry('他カテゴリ', daysAgo(1), { categoryId: 'e2' }),
      entry('固定費', daysAgo(1), { fixedCostId: 'x' }),
      entry('昔のメモ', daysAgo(400)),
      entry('対象', daysAgo(1)),
    ]
    expect(getMemoSuggestions(entries, options)).toEqual(['対象'])
  })

  it('入力中の文字を含むものだけに絞り、入力と完全に同じものは出さない', () => {
    const entries = [entry('スーパー', daysAgo(1)), entry('スーパー銭湯', daysAgo(1)), entry('コンビニ', daysAgo(1))]
    expect(getMemoSuggestions(entries, { ...options, query: 'スーパー' })).toEqual(['スーパー銭湯'])
  })

  it('編集中の支出自身のメモは数えない', () => {
    const editing = entry('自分', daysAgo(1))
    expect(getMemoSuggestions([editing], { ...options, excludeEntryId: editing.id })).toEqual([])
  })
})
