import { describe, it, expect } from 'vitest'
import { getRecordStreak } from './streak'

describe('getRecordStreak', () => {
  it('今日まで続いている日数を数える', () => {
    expect(getRecordStreak(['2026-12-16', '2026-12-17', '2026-12-18'], '2026-12-18')).toBe(3)
  })
  it('途中で途切れていたら、そこまで', () => {
    expect(getRecordStreak(['2026-12-15', '2026-12-17', '2026-12-18'], '2026-12-18')).toBe(2)
  })
  it('今日の記録が無ければ0', () => {
    expect(getRecordStreak(['2026-12-17'], '2026-12-18')).toBe(0)
  })
  it('月・年をまたいでも続けて数える', () => {
    expect(getRecordStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3)
  })
  it('同じ日に複数あっても1日として数える', () => {
    expect(getRecordStreak(['2026-12-18', '2026-12-18', '2026-12-17'], '2026-12-18')).toBe(2)
  })
})
