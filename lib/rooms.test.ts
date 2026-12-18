import { describe, it, expect } from 'vitest'
import { hashPassphrase, deriveJoinKey } from './rooms'

describe('deriveJoinKey', () => {
  it('64文字の16進数(SHA-256)になる(セキュリティルールで長さを確認している)', async () => {
    expect(await deriveJoinKey('合言葉')).toMatch(/^[0-9a-f]{64}$/)
  })
  it('groupId(合言葉のハッシュ)とは別の値になる', async () => {
    expect(await deriveJoinKey('合言葉')).not.toBe(await hashPassphrase('合言葉'))
  })
  it('前後の空白は無視する(groupId と同じ扱い)', async () => {
    expect(await deriveJoinKey('  合言葉 ')).toBe(await deriveJoinKey('合言葉'))
  })
  it('合言葉が違えば別の値になる', async () => {
    expect(await deriveJoinKey('合言葉A')).not.toBe(await deriveJoinKey('合言葉B'))
  })
})
