import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { db } from './firebase'
import { deriveJoinKey } from './rooms'

const memberRef = (groupId: string, uid: string) => doc(db, 'groups', groupId, 'members', uid)
const joinSecretRef = (groupId: string) => doc(db, 'groups', groupId, 'secret', 'join')

// ルームのデータを読み書きするには groups/{groupId}/members/{uid} のメンバー登録が必要(firestore.rules 参照)。
// 未登録なら合言葉から参加用の鍵を作って登録する。この仕組みより前からあるルームは鍵がまだ無いので、
// 合言葉を知っているメンバーが最初に開いたときに鍵も作る(鍵は一度作ると変更できない)
export async function ensureGroupMember(groupId: string, passphrase: string, uid: string): Promise<void> {
  try {
    if ((await getDoc(memberRef(groupId, uid))).exists()) return
  } catch (err) {
    // オフラインで確認できないときは、キャッシュのデータで表示を続ける
    if ((err as { code?: string }).code === 'unavailable') return
    throw err
  }
  const joinKey = await deriveJoinKey(passphrase)
  // 鍵が既にあれば作成は拒否される(更新は許可していない)ので、失敗は無視してよい
  await setDoc(joinSecretRef(groupId), { joinKey }).catch(() => {})
  await setDoc(memberRef(groupId, uid), { joinKey })
}

// ルームを離れたら、そのルームのデータにアクセスできないようメンバー登録を消す
export async function removeGroupMember(groupId: string, uid: string): Promise<void> {
  await deleteDoc(memberRef(groupId, uid))
}
