import type { Entry } from '../app/types'

// 金額未入力(メモだけ先に入れておき、金額は後から入力する「事前入力」)の支出かどうか
export function isPendingEntry(entry: Entry): boolean {
  return entry.amount <= 0
}
