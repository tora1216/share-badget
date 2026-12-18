// このアプリは配列全体を1ドキュメントに保存するため、手元の配列で丸ごと上書きすると
// 他の人が同時に加えた変更が消えてしまう。書き込む直前のサーバーの配列(server)に対して、
// 手元で変更する前の配列(base)と変更後の配列(next)の差分だけを適用する(3方向マージ)。
//
// - 手元で追加・変更した項目は next の内容を使う
// - 手元で削除した項目(base にあって next に無い)は消す
// - 手元で触っていない項目はサーバーの内容を使う(他の人の変更を残す)
// - 他の人が削除した項目(base にあってサーバーに無い)は、手元で変更していなければ消えたままにする
// - 他の人が追加した項目(base にも next にも無い)は末尾に残す
// 並び順は next に従う(並べ替えた結果を反映するため)
export function mergeItems<T>(base: T[], next: T[], server: T[], getKey: (item: T) => string): T[] {
  const baseMap = new Map(base.map(item => [getKey(item), item]))
  const serverMap = new Map(server.map(item => [getKey(item), item]))
  const nextKeys = new Set(next.map(getKey))
  const same = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)

  const result: T[] = []
  for (const item of next) {
    const key = getKey(item)
    const baseItem = baseMap.get(key)
    const serverItem = serverMap.get(key)
    if (!baseItem) {
      result.push(item) // 手元で追加
    } else if (!same(baseItem, item)) {
      result.push(item) // 手元で変更(他の人が削除していても変更を優先して残す)
    } else if (serverItem) {
      result.push(serverItem) // 手元では未変更 → サーバーの最新を使う
    }
    // 手元で未変更かつサーバーで削除済み → 削除を尊重して入れない
  }
  for (const item of server) {
    const key = getKey(item)
    if (!baseMap.has(key) && !nextKeys.has(key)) result.push(item) // 他の人が追加
  }
  return result
}
