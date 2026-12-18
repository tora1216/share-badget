import { describe, it, expect } from 'vitest'
import { getPeriodRange, isInPeriod, getPeriodKey } from './period'

describe('getPeriodRange', () => {
  it('精算日31(既定)ならカレンダー通りの1日〜末日', () => {
    expect(getPeriodRange(2026, 1, 31)).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(getPeriodRange(2026, 11, 31)).toEqual({ start: '2026-12-01', end: '2026-12-31' })
  })
  it('精算日25なら前月26日〜当月25日', () => {
    expect(getPeriodRange(2026, 2, 25)).toEqual({ start: '2026-02-26', end: '2026-03-25' })
  })
  it('1月の期間は前年12月から始まる', () => {
    expect(getPeriodRange(2027, 0, 25)).toEqual({ start: '2026-12-26', end: '2027-01-25' })
  })
  it('精算日がその月の日数を超える場合は末日に丸める', () => {
    expect(getPeriodRange(2026, 2, 30)).toEqual({ start: '2026-03-01', end: '2026-03-30' })
  })
})

describe('isInPeriod', () => {
  const range = { start: '2026-02-26', end: '2026-03-25' }
  it('開始日・終了日を含む', () => {
    expect(isInPeriod('2026-02-26', range)).toBe(true)
    expect(isInPeriod('2026-03-25', range)).toBe(true)
  })
  it('範囲外は含まない', () => {
    expect(isInPeriod('2026-02-25', range)).toBe(false)
    expect(isInPeriod('2026-03-26', range)).toBe(false)
  })
})

describe('getPeriodKey', () => {
  it('精算日以前の日付はその月の期間', () => {
    expect(getPeriodKey('2026-03-25', 25)).toBe('2026-03')
  })
  it('精算日より後の日付は翌月の期間', () => {
    expect(getPeriodKey('2026-03-26', 25)).toBe('2026-04')
    expect(getPeriodKey('2026-12-26', 25)).toBe('2027-01')
  })
  it('getPeriodRange と対応している', () => {
    for (const day of [1, 10, 25, 28, 31]) {
      const range = getPeriodRange(2026, 4, day)
      expect(getPeriodKey(range.start, day)).toBe('2026-05')
      expect(getPeriodKey(range.end, day)).toBe('2026-05')
    }
  })
})
