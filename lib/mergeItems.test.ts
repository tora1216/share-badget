import { describe, it, expect } from 'vitest'
import { mergeItems } from './mergeItems'

type Item = { id: string; v: string }
const key = (i: Item) => i.id
const item = (id: string, v = id) => ({ id, v })

describe('mergeItems', () => {
  it('他の人の変更が無ければ、手元の結果がそのまま入る', () => {
    const base = [item('a'), item('b')]
    const next = [item('a', 'A'), item('c')]
    expect(mergeItems(base, next, base, key)).toEqual([item('a', 'A'), item('c')])
  })

  it('同時に別々の項目を追加しても両方残る', () => {
    const base = [item('a')]
    const next = [item('a'), item('mine')]
    const server = [item('a'), item('theirs')]
    expect(mergeItems(base, next, server, key)).toEqual([item('a'), item('mine'), item('theirs')])
  })

  it('手元で触っていない項目は、他の人の変更を残す', () => {
    const base = [item('a'), item('b')]
    const next = [item('a', 'A'), item('b')]
    const server = [item('a'), item('b', 'B by other')]
    expect(mergeItems(base, next, server, key)).toEqual([item('a', 'A'), item('b', 'B by other')])
  })

  it('同じ項目を両方で変更した場合は、手元の変更を優先する', () => {
    const base = [item('a')]
    const next = [item('a', 'mine')]
    const server = [item('a', 'theirs')]
    expect(mergeItems(base, next, server, key)).toEqual([item('a', 'mine')])
  })

  it('手元で削除した項目は消える', () => {
    const base = [item('a'), item('b')]
    const next = [item('a')]
    expect(mergeItems(base, next, base, key)).toEqual([item('a')])
  })

  it('他の人が削除した項目は、手元で変更していなければ消えたまま', () => {
    const base = [item('a'), item('b')]
    const next = [item('a', 'A'), item('b')]
    const server = [item('a')]
    expect(mergeItems(base, next, server, key)).toEqual([item('a', 'A')])
  })

  it('他の人が削除した項目でも、手元で変更していれば残す', () => {
    const base = [item('a'), item('b')]
    const next = [item('a'), item('b', 'B')]
    const server = [item('a')]
    expect(mergeItems(base, next, server, key)).toEqual([item('a'), item('b', 'B')])
  })

  it('並べ替えは手元の順番に従う', () => {
    const base = [item('a'), item('b'), item('c')]
    const next = [item('c'), item('a'), item('b')]
    expect(mergeItems(base, next, base, key)).toEqual(next)
  })

  it('サーバーが空(まだドキュメントが無い)でも手元の追加は入る', () => {
    expect(mergeItems([], [item('a')], [], key)).toEqual([item('a')])
  })
})
