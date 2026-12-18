import { describe, it, expect } from 'vitest'
import type { Entry } from '../app/types'
import { isPendingEntry } from './pendingEntry'
import { isFixedCostEntry, getFixedCostCopyCandidates, buildFixedCostCopy } from './fixedCost'
import { getMemberBadgeClass } from './memberColor'

const entry = (fields: Partial<Entry>): Entry => ({
  id: '1', date: '2026-12-01', amount: 100, memo: '', categoryId: 'e1', type: 'expense', ...fields,
})

describe('isPendingEntry', () => {
  it('金額0は金額未入力(事前入力)', () => {
    expect(isPendingEntry(entry({ amount: 0 }))).toBe(true)
    expect(isPendingEntry(entry({ amount: 1 }))).toBe(false)
  })
})

describe('isFixedCostEntry', () => {
  it('fixedCostId があれば固定費', () => {
    expect(isFixedCostEntry(entry({ fixedCostId: 'x' }))).toBe(true)
    expect(isFixedCostEntry(entry({}))).toBe(false)
  })
})

describe('getFixedCostCopyCandidates', () => {
  const fixed = (id: string, date: string, fixedCostId: string) => entry({ id, date, fixedCostId })

  it('先月の固定費のうち、今月にまだ無い繰り返しだけを返す', () => {
    const entries = [
      fixed('rent-11', '2026-11-25', 'rent'),
      fixed('net-11', '2026-11-10', 'net'),
      fixed('rent-12', '2026-12-25', 'rent'),
      entry({ id: 'normal', date: '2026-11-05' }), // 固定費でない支出は対象外
    ]
    expect(getFixedCostCopyCandidates(entries, 2026, 11).map(e => e.id)).toEqual(['net-11'])
  })
  it('1月は前年12月から探す', () => {
    const entries = [fixed('rent-12', '2026-12-25', 'rent')]
    expect(getFixedCostCopyCandidates(entries, 2027, 0).map(e => e.id)).toEqual(['rent-12'])
  })
  it('その月は追加しないと決めたものは除く(別の月には影響しない)', () => {
    const entries = [fixed('rent-11', '2026-11-25', 'rent'), fixed('net-11', '2026-11-10', 'net')]
    const skips = { '2026-12': ['net'] }
    expect(getFixedCostCopyCandidates(entries, 2026, 11, skips).map(e => e.id)).toEqual(['rent-11'])
    expect(getFixedCostCopyCandidates([fixed('net-12', '2026-12-10', 'net')], 2027, 0, skips).map(e => e.id)).toEqual(['net-12'])
  })
  it('2か月ごとの固定費は、前回から2か月後の月だけ候補になる', () => {
    const water = entry({ id: 'water-10', date: '2026-10-20', fixedCostId: 'water', fixedCostCycle: 2 })
    expect(getFixedCostCopyCandidates([water], 2026, 10)).toEqual([]) // 11月は請求なし
    expect(getFixedCostCopyCandidates([water], 2026, 11).map(e => e.id)).toEqual(['water-10']) // 12月
  })
  it('毎月の固定費で、先月を追加しなかったものは候補にならない(終わったものとみなす)', () => {
    const entries = [fixed('net-10', '2026-10-10', 'net')]
    expect(getFixedCostCopyCandidates(entries, 2026, 11)).toEqual([])
  })
  it('対象の月より後の支出はコピー元にしない', () => {
    const entries = [fixed('rent-11', '2026-11-25', 'rent'), fixed('rent-01', '2027-01-25', 'rent')]
    expect(getFixedCostCopyCandidates(entries, 2026, 11).map(e => e.id)).toEqual(['rent-11'])
  })
  it('全部追加済みなら空', () => {
    const entries = [fixed('a', '2026-11-25', 'rent'), fixed('b', '2026-12-25', 'rent')]
    expect(getFixedCostCopyCandidates(entries, 2026, 11)).toEqual([])
  })
})

describe('buildFixedCostCopy', () => {
  it('同じ日付・金額で指定した月に作り、精算済みは引き継がない', () => {
    const src = entry({ id: 's', date: '2026-11-25', amount: 80000, fixedCostId: 'rent', warikan: true, warikanSettled: true })
    expect(buildFixedCostCopy(src, 2026, 11, 'new', 'me')).toMatchObject({
      id: 'new', date: '2026-12-25', amount: 80000, fixedCostId: 'rent', warikanSettled: false, createdBy: 'me',
    })
  })
  it('月末を超える日付はその月の末日にする', () => {
    const src = entry({ date: '2027-01-31', fixedCostId: 'x' })
    expect(buildFixedCostCopy(src, 2027, 1, 'new').date).toBe('2027-02-28')
  })
  it('金額が毎回変わる固定費は、金額未入力(負担額も0)で作る', () => {
    const src = entry({
      date: '2026-10-20', amount: 6400, fixedCostId: 'water', fixedCostVariableAmount: true,
      warikan: true, warikanSplits: { a: 3200, b: 3200 },
    })
    const copy = buildFixedCostCopy(src, 2026, 11, 'new')
    expect(copy.amount).toBe(0)
    expect(copy.warikanSplits).toEqual({ a: 0, b: 0 })
    expect(copy.fixedCostVariableAmount).toBe(true) // 次回も金額未入力でコピーされるよう設定を引き継ぐ
  })
})

describe('getMemberBadgeClass', () => {
  const members = ['1人目', '2人目']
  it('1人目は緑、2人目は青', () => {
    expect(getMemberBadgeClass('1人目', members)).toContain('green')
    expect(getMemberBadgeClass('2人目', members)).toContain('blue')
  })
  it('メンバーに居ない人はグレー', () => {
    expect(getMemberBadgeClass('抜けた人', members)).toContain('gray')
  })
})
