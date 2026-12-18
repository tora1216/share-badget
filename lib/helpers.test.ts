import { describe, it, expect } from 'vitest'
import type { Entry } from '../app/types'
import { isPendingEntry } from './pendingEntry'
import { isFixedCostEntry } from './fixedCost'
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
