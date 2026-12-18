import { describe, it, expect } from 'vitest'
import {
  splitEqual,
  splitByRatio,
  computeSplits,
  equalRatios,
  balanceRatios,
  deriveRatios,
  isUnevenSplit,
  getOrderedSplitShares,
  computeSettlementSummary,
} from './warikan'

describe('splitEqual', () => {
  it('割り切れる金額は均等に分ける', () => {
    expect(splitEqual(1000, 2)).toEqual([500, 500])
  })
  it('端数は先頭の人から1円ずつ上乗せし、合計は元の金額と一致する', () => {
    const result = splitEqual(1000, 3)
    expect(result).toEqual([334, 333, 333])
    expect(result.reduce((a, b) => a + b, 0)).toBe(1000)
  })
  it('人数が0なら空配列', () => {
    expect(splitEqual(1000, 0)).toEqual([])
  })
})

describe('splitByRatio', () => {
  it('比率どおりに分ける', () => {
    expect(splitByRatio(1000, [70, 30])).toEqual([700, 300])
  })
  it('端数は端数の大きい人から配り、合計は元の金額と一致する', () => {
    const result = splitByRatio(1000, [1, 1, 1])
    expect(result.reduce((a, b) => a + b, 0)).toBe(1000)
    expect(Math.max(...result) - Math.min(...result)).toBeLessThanOrEqual(1)
  })
  it('比率の合計が0なら全員0円', () => {
    expect(splitByRatio(1000, [0, 0])).toEqual([0, 0])
  })
})

describe('computeSplits', () => {
  const members = ['たろう', 'はなこ']

  it('均等', () => {
    expect(computeSplits('equal', 1001, members, {}, {})).toEqual({ たろう: 501, はなこ: 500 })
  })
  it('比率(未入力の人は50として扱う)', () => {
    expect(computeSplits('ratio', 1000, members, { たろう: 30, はなこ: 70 }, {})).toEqual({ たろう: 300, はなこ: 700 })
    expect(computeSplits('ratio', 1000, members, {}, {})).toEqual({ たろう: 500, はなこ: 500 })
  })
  it('金額指定は計算せず、参加メンバーの入力値だけ引き継ぐ', () => {
    expect(computeSplits('amount', 9999, members, {}, { たろう: 100, 抜けた人: 50 })).toEqual({ たろう: 100, はなこ: 0 })
  })
  it('参加メンバーがいなければ空', () => {
    expect(computeSplits('equal', 1000, [], {}, {})).toEqual({})
  })
})

describe('equalRatios', () => {
  it('合計100%になるよう均等に分ける', () => {
    expect(equalRatios(['a', 'b'])).toEqual({ a: 50, b: 50 })
    expect(equalRatios(['a', 'b', 'c'])).toEqual({ a: 33.3, b: 33.3, c: 33.4 })
  })
  it('メンバーがいなければ空', () => {
    expect(equalRatios([])).toEqual({})
  })
})

describe('balanceRatios', () => {
  it('2人なら、もう1人は100から引いた残り', () => {
    expect(balanceRatios(['a', 'b'], { a: 50, b: 50 }, 'a', 70)).toEqual({ a: 70, b: 30 })
  })
  it('3人以上なら、残りの人へ今の比率の割合で配る', () => {
    expect(balanceRatios(['a', 'b', 'c'], { a: 20, b: 60, c: 20 }, 'a', 40)).toEqual({ a: 40, b: 45, c: 15 })
  })
  it('残りの人が全員0なら均等に配る', () => {
    expect(balanceRatios(['a', 'b', 'c'], { a: 100, b: 0, c: 0 }, 'a', 50)).toEqual({ a: 50, b: 25, c: 25 })
  })
  it('合計は常に100になる', () => {
    const result = balanceRatios(['a', 'b', 'c'], { a: 33.3, b: 33.3, c: 33.4 }, 'b', 10)
    expect(Object.values(result).reduce((s, v) => s + v, 0)).toBeCloseTo(100)
  })
  it('0〜100の範囲に収める', () => {
    expect(balanceRatios(['a', 'b'], {}, 'a', 150)).toEqual({ a: 100, b: 0 })
    expect(balanceRatios(['a', 'b'], {}, 'a', -5)).toEqual({ a: 0, b: 100 })
  })
})

describe('deriveRatios', () => {
  it('保存済みの負担額から比率(%)を逆算する', () => {
    expect(deriveRatios(['たろう', 'はなこ'], { たろう: 700, はなこ: 300 })).toEqual({ たろう: 70, はなこ: 30 })
  })
  it('小数1桁で丸める', () => {
    expect(deriveRatios(['たろう', 'はなこ'], { たろう: 63000, はなこ: 105000 })).toEqual({ たろう: 37.5, はなこ: 62.5 })
  })
  it('逆算した比率で計算し直すと、元の負担額に戻る(割り切れる比率の場合)', () => {
    const splits = { たろう: 63000, はなこ: 105000 }
    const ratios = deriveRatios(['たろう', 'はなこ'], splits)
    expect(computeSplits('ratio', 168000, ['たろう', 'はなこ'], ratios, {})).toEqual(splits)
  })
  it('合計が0(金額未入力)なら空', () => {
    expect(deriveRatios(['たろう', 'はなこ'], { たろう: 0, はなこ: 0 })).toEqual({})
  })
})

describe('isUnevenSplit', () => {
  it('2円以上の差があれば均等でない', () => {
    expect(isUnevenSplit({ warikan: true, warikanSplits: { a: 700, b: 300 } })).toBe(true)
  })
  it('端数による1円の差は均等とみなす', () => {
    expect(isUnevenSplit({ warikan: true, warikanSplits: { a: 501, b: 500 } })).toBe(false)
  })
  it('割り勘でない・負担額が無い・1人だけの場合は対象外', () => {
    expect(isUnevenSplit({ warikan: false, warikanSplits: { a: 700, b: 300 } })).toBe(false)
    expect(isUnevenSplit({ warikan: true })).toBe(false)
    expect(isUnevenSplit({ warikan: true, warikanSplits: { a: 1000 } })).toBe(false)
  })
})

describe('getOrderedSplitShares', () => {
  it('自分の負担額を先頭にし、残りは元の並び順', () => {
    const entry = { warikanSplits: { はなこ: 105000, たろう: 63000, じろう: 1000 } }
    expect(getOrderedSplitShares(entry, 'たろう')).toEqual([63000, 105000, 1000])
  })
  it('自分が含まれていなければ元の並び順のまま', () => {
    expect(getOrderedSplitShares({ warikanSplits: { a: 1, b: 2 } }, 'z')).toEqual([1, 2])
  })
})

describe('computeSettlementSummary', () => {
  it('立て替えた人へ、他の人が自分の負担額を払う', () => {
    const transfers = computeSettlementSummary([
      { amount: 1000, paidBy: 'たろう', warikanSplits: { たろう: 500, はなこ: 500 } },
    ])
    expect(transfers).toEqual([{ from: 'はなこ', to: 'たろう', amount: 500 }])
  })
  it('お互いに立て替えた分は相殺する', () => {
    const transfers = computeSettlementSummary([
      { amount: 1000, paidBy: 'たろう', warikanSplits: { たろう: 500, はなこ: 500 } },
      { amount: 600, paidBy: 'はなこ', warikanSplits: { たろう: 300, はなこ: 300 } },
    ])
    expect(transfers).toEqual([{ from: 'はなこ', to: 'たろう', amount: 200 }])
  })
  it('貸し借りがちょうど同じなら送金は無し', () => {
    const transfers = computeSettlementSummary([
      { amount: 1000, paidBy: 'たろう', warikanSplits: { たろう: 500, はなこ: 500 } },
      { amount: 1000, paidBy: 'はなこ', warikanSplits: { たろう: 500, はなこ: 500 } },
    ])
    expect(transfers).toEqual([])
  })
  it('支払った人が未設定の支出は計算に含めない', () => {
    expect(computeSettlementSummary([{ amount: 1000, warikanSplits: { a: 500, b: 500 } }])).toEqual([])
  })
  it('3人以上でも送金額の合計が負担のずれと一致する', () => {
    const transfers = computeSettlementSummary([
      { amount: 3000, paidBy: 'a', warikanSplits: { a: 1000, b: 1000, c: 1000 } },
    ])
    expect(transfers).toHaveLength(2)
    expect(transfers.every(t => t.to === 'a')).toBe(true)
    expect(transfers.reduce((s, t) => s + t.amount, 0)).toBe(2000)
  })
})
