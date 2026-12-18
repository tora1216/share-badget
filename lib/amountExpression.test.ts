import { describe, it, expect } from 'vitest'
import { evaluateAmount, isAmountExpression } from './amountExpression'

describe('evaluateAmount', () => {
  it('ふつうの数値はそのまま', () => {
    expect(evaluateAmount('1200')).toBe(1200)
  })
  it('空欄は0', () => {
    expect(evaluateAmount('')).toBe(0)
    expect(evaluateAmount('  ')).toBe(0)
  })
  it('足し算・引き算', () => {
    expect(evaluateAmount('1200+340')).toBe(1540)
    expect(evaluateAmount('1000-250+30')).toBe(780)
  })
  it('掛け算・割り算は足し算より先に計算する', () => {
    expect(evaluateAmount('100+200*3')).toBe(700)
    expect(evaluateAmount('3000/3')).toBe(1000)
  })
  it('括弧を使える', () => {
    expect(evaluateAmount('(1200+300)/2')).toBe(750)
  })
  it('結果は1円単位に四捨五入する', () => {
    expect(evaluateAmount('1000/3')).toBe(333)
    expect(evaluateAmount('1001/2')).toBe(501)
  })
  it('全角の数字・記号、カンマ、円、空白を受け付ける', () => {
    expect(evaluateAmount('１２００＋３４０')).toBe(1540)
    expect(evaluateAmount('1,200 円 × 2')).toBe(2400)
    expect(evaluateAmount('3000÷3')).toBe(1000)
  })
  it('式として読めなければ null', () => {
    expect(evaluateAmount('abc')).toBeNull()
    expect(evaluateAmount('1200+')).toBeNull()
    expect(evaluateAmount('(1200')).toBeNull()
    expect(evaluateAmount('1/0')).toBeNull()
  })
})

describe('isAmountExpression', () => {
  it('計算記号を含む式だけを式とみなす', () => {
    expect(isAmountExpression('1200+340')).toBe(true)
    expect(isAmountExpression('1200 × 2')).toBe(true)
    expect(isAmountExpression('1200')).toBe(false)
    expect(isAmountExpression('-1200')).toBe(false)
    expect(isAmountExpression('1200+')).toBe(false)
  })
})
