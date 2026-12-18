import { describe, it, expect } from 'vitest'
import type { Entry } from '../app/types'
import { getEntryCreatedAt, isNewFromOthers } from './newEntries'

const entry = (fields: Partial<Entry>): Entry => ({
  id: '1766000000000', date: '2026-12-18', amount: 100, memo: '', categoryId: 'e1', type: 'expense', ...fields,
})

describe('getEntryCreatedAt', () => {
  it('idの時刻を取り出す(固定費のコピーの「時刻-連番」にも対応)', () => {
    expect(getEntryCreatedAt(entry({ id: '1766000000000' }))).toBe(1766000000000)
    expect(getEntryCreatedAt(entry({ id: '1766000000000-2' }))).toBe(1766000000000)
  })
  it('時刻でないidは null', () => {
    expect(getEntryCreatedAt(entry({ id: 'abc' }))).toBeNull()
    expect(getEntryCreatedAt(entry({ id: '12' }))).toBeNull()
  })
})

describe('isNewFromOthers', () => {
  const since = 1765000000000
  it('前回より後に他の人が追加したものは新着', () => {
    expect(isNewFromOthers(entry({ createdBy: 'partner' }), 'me', since)).toBe(true)
  })
  it('自分が追加したものは新着にしない', () => {
    expect(isNewFromOthers(entry({ createdBy: 'me' }), 'me', since)).toBe(false)
  })
  it('前回より前に追加されたものは新着にしない', () => {
    expect(isNewFromOthers(entry({ id: '1764000000000', createdBy: 'partner' }), 'me', since)).toBe(false)
  })
  it('追加した人が記録されていない古い支出は新着にしない', () => {
    expect(isNewFromOthers(entry({}), 'me', since)).toBe(false)
  })
})
