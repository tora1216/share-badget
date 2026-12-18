import type { Entry } from '../app/types'

// 支出のidは追加した時刻(Date.now())から作っているので、そこから追加時刻を取り出す(固定費のコピーは "時刻-連番")
export function getEntryCreatedAt(entry: Entry): number | null {
  const created = parseInt(entry.id, 10)
  return Number.isFinite(created) && created >= 1e12 ? created : null
}

// 前回アプリを開いた後に、自分以外のメンバーが追加した支出か(追加した人が記録されていない古い支出は対象外)
export function isNewFromOthers(entry: Entry, myUid: string, since: number): boolean {
  if (!entry.createdBy || entry.createdBy === myUid) return false
  const created = getEntryCreatedAt(entry)
  return created !== null && created > since
}

// 前回アプリでルームを開いた時刻は、端末ごとに localStorage に覚えておく(初めてなら0 = 何も新着にしない基準を呼び出し側で決める)
const lastSeenKey = (groupId: string) => `share-badget-last-seen:${groupId}`

export function readLastSeen(groupId: string): number | null {
  try {
    const value = Number(localStorage.getItem(lastSeenKey(groupId)))
    return value > 0 ? value : null
  } catch {
    return null
  }
}

export function writeLastSeen(groupId: string, at: number): void {
  try {
    localStorage.setItem(lastSeenKey(groupId), String(at))
  } catch {
    // 保存できない環境では新着の印が出ないだけなので無視する
  }
}
