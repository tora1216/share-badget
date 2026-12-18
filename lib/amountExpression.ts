// 金額欄に入力された計算式(例: "1200+340")を計算する。eval は使わず、四則演算と括弧だけを解釈する。
// 全角の数字・記号、カンマ、「円」、空白は取り除いてから計算し、結果は1円単位に四捨五入する。
// 空欄なら 0、式として読めなければ null を返す
export function evaluateAmount(input: string): number | null {
  const text = input
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[＋]/g, '+')
    .replace(/[ー－−‐]/g, '-')
    .replace(/[×＊xX]/g, '*')
    .replace(/[÷／]/g, '/')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[．]/g, '.')
    .replace(/[,，円\s]/g, '')
  if (text === '') return 0
  if (!/^[0-9+\-*/().]+$/.test(text)) return null

  let pos = 0
  const peek = () => text[pos]

  // 式 = 項 (('+' | '-') 項)*
  const parseExpression = (): number => {
    let value = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = text[pos++]
      const rhs = parseTerm()
      value = op === '+' ? value + rhs : value - rhs
    }
    return value
  }
  // 項 = 因子 (('*' | '/') 因子)*
  const parseTerm = (): number => {
    let value = parseFactor()
    while (peek() === '*' || peek() === '/') {
      const op = text[pos++]
      const rhs = parseFactor()
      value = op === '*' ? value * rhs : value / rhs
    }
    return value
  }
  // 因子 = 数値 | '(' 式 ')' | '-' 因子
  const parseFactor = (): number => {
    if (peek() === '-') { pos++; return -parseFactor() }
    if (peek() === '(') {
      pos++
      const value = parseExpression()
      if (text[pos++] !== ')') throw new Error('閉じ括弧がありません')
      return value
    }
    const match = /^\d+(\.\d+)?|^\.\d+/.exec(text.slice(pos))
    if (!match) throw new Error('数値がありません')
    pos += match[0].length
    return Number(match[0])
  }

  try {
    const value = parseExpression()
    if (pos !== text.length || !Number.isFinite(value)) return null
    return Math.round(value)
  } catch {
    return null
  }
}

// 入力に計算記号が含まれているか(「= 1,540円」の計算結果を見せるかどうかの判定に使う)
export function isAmountExpression(input: string): boolean {
  return /\d\s*[+＋\-－−ー*＊×xX/／÷]\s*[\d(（]/.test(input)
}
