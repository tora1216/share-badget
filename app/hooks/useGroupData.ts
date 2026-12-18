'use client'

import { useState, useEffect, useRef } from 'react'
import { doc, setDoc, deleteDoc, onSnapshot, runTransaction } from 'firebase/firestore'
import type { Entry, Category, Participant, Todo, Settlement, SettleCheckItem } from '../types'
import { DEFAULT_CATEGORIES } from '../types'
import { db } from '../../lib/firebase'
import { mergeItems } from '../../lib/mergeItems'
import { ensureGroupMember } from '../../lib/membership'
import type { FixedCostSkips } from '../../lib/fixedCost'

// 配列として保存しているドキュメント名と、項目を識別するキー
type ListDocName = 'entries' | 'settlements' | 'categories' | 'participants' | 'todos' | 'settleChecks'
const getItemKey = (name: ListDocName) => (item: unknown) =>
  name === 'participants' ? (item as Participant).uid : (item as { id: string }).id

// 予定機能を廃止したときに残っていた予定データの削除を、ルームごとに一度だけ行う(端末ごとに記録)
const EVENTS_CLEANUP_KEY = 'share-badget-events-cleaned'
const cleanupLegacyEvents = (groupId: string) => {
  const key = `${EVENTS_CLEANUP_KEY}:${groupId}`
  if (localStorage.getItem(key) === 'true') return
  deleteDoc(doc(db, 'groups', groupId, 'data', 'events'))
    .then(() => localStorage.setItem(key, 'true'))
    .catch(err => console.error('予定データの削除に失敗しました', err))
}

// ルーム(グループ)の共有データを Firestore からリアルタイムに購読し、書き込み関数とあわせて返す。
// passphrase はメンバー登録(参加用の鍵の作成)に使う
export function useGroupData(groupId: string, passphrase: string, uid: string) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [todos, setTodos] = useState<Todo[]>([])
  const [settleChecks, setSettleChecks] = useState<SettleCheckItem[]>([])
  const [roomName, setRoomName] = useState('')
  const [settlementDay, setSettlementDay] = useState(31)
  const [metaInviteCode, setMetaInviteCode] = useState('')
  const [fixedCostSkips, setFixedCostSkips] = useState<FixedCostSkips>({})

  // 書き込み時の3方向マージの基準にする「最後に受け取った配列」(カテゴリの初期値補完などをする前の生データ)
  const latestRef = useRef<Partial<Record<ListDocName, unknown[]>>>({})

  useEffect(() => {
    if (!groupId || !uid) return
    latestRef.current = {}
    const ref = (name: string) => doc(db, 'groups', groupId, 'data', name)
    const onError = (name: string) => (err: Error) => console.error(`Firestoreの購読に失敗しました (${name})`, err)
    const listen = <T,>(name: ListDocName, apply: (items: T[] | undefined) => void) =>
      onSnapshot(ref(name), snap => {
        const items = snap.data()?.items as T[] | undefined
        latestRef.current[name] = items ?? []
        apply(items)
      }, onError(name))

    let cancelled = false
    let unsubscribers: (() => void)[] = []
    // データの読み書きにはメンバー登録が必要なので、先に登録を済ませてから購読する。
    // 登録に失敗しても(新しいセキュリティルールを反映する前など)購読は試みる
    ensureGroupMember(groupId, passphrase, uid)
      .catch(err => console.error('ルームのメンバー登録に失敗しました', err))
      .finally(() => {
        if (cancelled) return
        cleanupLegacyEvents(groupId)
        unsubscribers = [
          listen<Entry>('entries', items => setEntries(items ?? [])),
          listen<Settlement>('settlements', items => setSettlements(items ?? [])),
          listen<Category>('categories', items => setCategories(items && items.length > 0 ? items : DEFAULT_CATEGORIES)),
          listen<Participant>('participants', items => setParticipants(items ?? [])),
          listen<Todo>('todos', items => setTodos(items ?? [])),
          listen<SettleCheckItem>('settleChecks', items => setSettleChecks(items ?? [])),
          onSnapshot(ref('meta'), snap => {
            setRoomName((snap.data()?.name as string | undefined) ?? '')
            setSettlementDay((snap.data()?.settlementDay as number | undefined) ?? 31)
            setMetaInviteCode((snap.data()?.inviteCode as string | undefined) ?? '')
            setFixedCostSkips((snap.data()?.fixedCostSkips as FixedCostSkips | undefined) ?? {})
          }, onError('meta')),
        ]
      })
    return () => {
      cancelled = true
      unsubscribers.forEach(u => u())
    }
  }, [groupId, passphrase, uid])

  // 配列ドキュメントを書き込む。手元の変更(最後に受け取った配列 → next の差分)だけを、
  // トランザクション内で読んだサーバーの最新の配列に適用するので、同時に書き込んだ他の人の変更が消えない。
  // オフラインなどでトランザクションが使えない場合は、従来どおり next で上書きする
  const writeGroupData = <T,>(name: ListDocName, next: T[]) => {
    if (!groupId) return
    // トランザクションはサーバーの応答まで手元のキャッシュに反映されないため、画面には先に反映しておく
    const setters: Record<ListDocName, (items: never[]) => void> = {
      entries: setEntries, settlements: setSettlements, categories: setCategories,
      participants: setParticipants, todos: setTodos, settleChecks: setSettleChecks,
    }
    setters[name](next as never[])
    const docRef = doc(db, 'groups', groupId, 'data', name)
    const base = (latestRef.current[name] ?? []) as T[]
    const getKey = getItemKey(name) as (item: T) => string
    runTransaction(db, async tx => {
      const snap = await tx.get(docRef)
      const server = (snap.data()?.items as T[] | undefined) ?? []
      tx.set(docRef, { items: mergeItems(base, next, server, getKey) })
    }).catch(err => {
      console.warn(`トランザクションでの書き込みに失敗したため上書き保存します (${name})`, err)
      setDoc(docRef, { items: next })
        .catch(err2 => console.error(`Firestoreへの書き込みに失敗しました (${name})`, err2))
    })
  }

  const updateMeta = (fields: Record<string, unknown>, errorMessage: string) => {
    if (!groupId) return
    setDoc(doc(db, 'groups', groupId, 'data', 'meta'), fields, { merge: true })
      .catch(err => console.error(errorMessage, err))
  }

  // ルームを抜けた直後に前のルームのデータが見えないよう、手元の表示をすぐ空にする
  const clearGroupData = () => {
    setEntries([])
    setSettlements([])
    setCategories(DEFAULT_CATEGORIES)
    setParticipants([])
    setTodos([])
    setSettleChecks([])
    setRoomName('')
    setFixedCostSkips({})
  }

  return {
    entries, settlements, categories, participants, todos, settleChecks,
    roomName, settlementDay, metaInviteCode, fixedCostSkips,
    writeGroupData, updateMeta, clearGroupData,
  }
}
