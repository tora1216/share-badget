'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { doc, setDoc, getDoc, deleteDoc, onSnapshot } from 'firebase/firestore'
import { onAuthStateChanged, type User } from 'firebase/auth'
import type { Entry, Category, Todo, Settlement, SettleCheckItem } from '../types'
import { DEFAULT_FIXED_CATEGORIES } from '../types'
import { computeSettlementSummary, isUnevenSplit } from '../../lib/warikan'
import { getPeriodRange, isInPeriod } from '../../lib/period'
import { isFixedCostEntry, getFixedCostCopyCandidates, buildFixedCostCopy, monthKeyOf } from '../../lib/fixedCost'
import { isPendingEntry } from '../../lib/pendingEntry'
import { getRecordStreak } from '../../lib/streak'
import { isNewFromOthers, readLastSeen, writeLastSeen } from '../../lib/newEntries'
import { getBudgetSummary } from '../../lib/budget'
import { getMemberBadgeClass } from '../../lib/memberColor'
import { db, auth } from '../../lib/firebase'
import { generateInviteCode, type UserRooms } from '../../lib/rooms'
import { getWarikanDefaults, setWarikanDefaults as persistWarikanDefaults, type WarikanDefaults } from '../../lib/settings'
import { useGroupData } from '../hooks/useGroupData'
import { removeGroupMember } from '../../lib/membership'
import ManagePage from './ManagePage'
import ReportPage from './ReportPage'
import WarikanListPage from './WarikanListPage'
import TodoPage from './TodoPage'
import SettleCheckCard from './SettleCheckCard'
import MenuPage from './MenuPage'
import SettingsInfoModal from './SettingsInfoModal'
import LoginPage from './LoginPage'
import RoomGate from './RoomGate'
import RoomListModal from './RoomListModal'
import PendingIcon from './PendingIcon'
import InfoIcon from './InfoIcon'
import SplitSharesBadge from './SplitSharesBadge'
import MonthCalendar, { DAYS_OF_WEEK, type MonthSlide } from './MonthCalendar'
import EntryDialog, { type EntryDialogRequest } from './EntryDialog'
import SwipeableRow from './SwipeableRow'
import SaveToast, { type SaveToastContent } from './SaveToast'
import BudgetGauge from './BudgetGauge'
import { useConfirm } from './ConfirmDialog'

type NavTab = 'calendar' | 'manage' | 'report' | 'warikan' | 'todo' | 'menu'

export default function CalendarPage() {
  const today = new Date()
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  const [currentYear, setCurrentYear] = useState(today.getFullYear())
  const [currentMonth, setCurrentMonth] = useState(today.getMonth())
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [userRooms, setUserRooms] = useState<UserRooms | null>(null)
  const [userRoomsChecked, setUserRoomsChecked] = useState(false)
  // ダークモードと割り勘のデフォルト設定は端末(ユーザー)ごとのローカル設定なので localStorage から読む
  // (サーバー側の描画ではログイン確認前で何も表示しないため、初期値が端末と異なっても問題ない)
  const [darkMode, setDarkMode] = useState(() => typeof window !== 'undefined' && localStorage.getItem('share-badget-dark') === 'true')
  const [warikanDefaults, setWarikanDefaultsState] = useState<WarikanDefaults>(getWarikanDefaults)

  const activeGroupId = userRooms?.mainRoomId || ''
  const activeRoom = userRooms?.rooms.find(r => r.groupId === activeGroupId)
  const {
    entries, settlements, categories, participants, todos, settleChecks,
    roomName, settlementDay, metaInviteCode, fixedCostSkips,
    writeGroupData, updateMeta, clearGroupData,
  } = useGroupData(activeGroupId, activeRoom?.passphrase ?? '', authUser?.uid ?? '')

  const myDisplayName = participants.find(p => p.uid === authUser?.uid)?.displayName ?? authUser?.displayName ?? ''
  // 割り勘・タスク担当者などの選択肢は「参加中のメンバー」から直接導出する(別リストとして二重管理しない)
  const members = participants.map(p => p.displayName)

  // 日付ごとの明細グループへのスクロール参照
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({})
  // ヘッダーの下に固定している「月の切り替え＋カレンダー」(明細へスクロールするときの位置合わせに使う)
  const calendarStickyRef = useRef<HTMLDivElement>(null)

  // 支出の入力画面。開くたびに n を変えて key にし、入力内容を初期化する
  const [dialog, setDialog] = useState<{ request: EntryDialogRequest; n: number } | null>(null)
  const dialogCountRef = useRef(0)
  // 保存したときの通知(n を key にして、続けて保存したときも演出をやり直す)
  const [saveToast, setSaveToast] = useState<{ content: SaveToastContent; n: number } | null>(null)
  // 右スワイプでボタンを出している明細(同時に開くのは1行だけ)
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null)
  // ホーム画面のショートカットから「支出を追加」で起動したか
  const [lastSeen, setLastSeen] = useState<{ groupId: string; at: number } | null>(null)
  const [launchAdd, setLaunchAdd] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('action') === 'add',
  )

  const [activeNav, setActiveNav] = useState<NavTab>('calendar')
  const [lastNav, setLastNav] = useState<NavTab>('calendar')
  const [settingsInfoOpen, setSettingsInfoOpen] = useState(false)
  const [roomListOpen, setRoomListOpen] = useState(false)
  const [addingRoom, setAddingRoom] = useState(false)
  const [yearMonthPickerOpen, setYearMonthPickerOpen] = useState(false)
  const askConfirm = useConfirm()

  // ダブルクリック検出用
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastClickedDateRef = useRef<string | null>(null)
  // 前後の月へ移動したときのスライド表示用
  const [monthSlide, setMonthSlide] = useState<MonthSlide>({ dir: null, n: 0 })

  const saveWarikanDefaults = (next: WarikanDefaults) => {
    persistWarikanDefaults(next)
    setWarikanDefaultsState(next)
  }

  // Googleログイン状態を確認
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, user => {
      setAuthUser(user)
      setAuthChecked(true)
      // ログインしたらルーム一覧の読み込み待ちに戻す(ログアウト時は読み込むものが無いので完了扱い)
      setUserRoomsChecked(!user)
      if (!user) setUserRooms(null)
    })
    return () => unsubAuth()
  }, [])

  // ログインしているユーザーが所属しているルーム一覧を購読
  useEffect(() => {
    if (!authUser) return
    const unsub = onSnapshot(doc(db, 'users', authUser.uid), snap => {
      setUserRooms(snap.exists() ? (snap.data() as UserRooms) : { rooms: [], mainRoomId: '' })
      setUserRoomsChecked(true)
    })
    return () => unsub()
  }, [authUser])

  const switchRoom = (groupId: string) => {
    if (!authUser || !userRooms) return
    setDoc(doc(db, 'users', authUser.uid), { rooms: userRooms.rooms, mainRoomId: groupId })
      .catch(err => console.error('ルームの切り替えに失敗しました', err))
  }

  const leaveRoom = () => {
    if (!authUser || !userRooms) return
    const remaining = userRooms.rooms.filter(r => r.groupId !== activeGroupId)
    const nextMainRoomId = remaining.length > 0 ? remaining[remaining.length - 1].groupId : ''
    setDoc(doc(db, 'users', authUser.uid), { rooms: remaining, mainRoomId: nextMainRoomId })
      .catch(err => console.error('ルームを離れる処理に失敗しました', err))
    // メンバー登録も消して、離れたルームのデータを読み書きできないようにする
    removeGroupMember(activeGroupId, authUser.uid)
      .catch(err => console.error('ルームのメンバー登録の削除に失敗しました', err))
    clearGroupData()
  }

  const renameDisplayName = (name: string) => {
    const trimmed = name.trim()
    const uid = authUser?.uid
    if (!trimmed || !uid || !activeGroupId) return
    writeGroupData('participants', participants.map(p => (p.uid === uid ? { ...p, displayName: trimmed } : p)))
  }

  // メニューを開く。メニューアイコンの再タップで元のタブへ戻れるよう、開く前にいたタブを覚えておく
  const openMenu = () => {
    if (activeNav !== 'menu') setLastNav(activeNav)
    setActiveNav('menu')
  }

  const toggleDarkMode = () => {
    const next = !darkMode
    setDarkMode(next)
    localStorage.setItem('share-badget-dark', String(next))
    document.documentElement.classList.toggle('dark', next)
  }

  const openDialog = (dateStr: string, fixedCost = false) => {
    setDialog({ request: { kind: 'new', date: dateStr, fixedCost }, n: ++dialogCountRef.current })
  }

  const openEditEntry = (entry: Entry) => {
    setDialog({ request: { kind: 'edit', entry }, n: ++dialogCountRef.current })
  }

  // 同じ内容を今日の日付で入力する(毎日のコンビニなど、繰り返しの支出をすぐ入れられるように)
  const openCopyEntry = (entry: Entry) => {
    setDialog({ request: { kind: 'copy', entry, date: todayStr }, n: ++dialogCountRef.current })
  }

  // ホーム画面のショートカット(/?action=add)から起動したら、URLからパラメータを消しておく(再読み込みで再度開かないように)
  useEffect(() => {
    if (launchAdd) window.history.replaceState(null, '', window.location.pathname)
  }, [launchAdd])
  // メンバー(=ルームのデータ)を読み込めたら、今日の入力画面を開く(描画中に一度だけ state を切り替える)
  if (launchAdd && participants.length > 0) {
    setLaunchAdd(false)
    setActiveNav('calendar')
    setDialog({ request: { kind: 'new', date: todayStr, fixedCost: false }, n: 0 })
  }

  // 「新着」の基準にする、前回このルームを開いた時刻。ルームを開いたときに一度だけ読み、
  // 開いている間は同じ基準のまま印を出し続ける(初めて開いた端末では何も新着にしない)
  if (activeGroupId && lastSeen?.groupId !== activeGroupId) {
    setLastSeen({ groupId: activeGroupId, at: readLastSeen(activeGroupId) ?? Number.POSITIVE_INFINITY })
  }
  // 次に開いたときの基準として、今回開いた時刻を残す
  useEffect(() => {
    if (activeGroupId) writeLastSeen(activeGroupId, Date.now())
  }, [activeGroupId])

  // 明細のその日の見出しまでスクロールする。固定しているカレンダーの下に見出しが来るよう、カレンダーの高さ分ずらす
  const scrollToDateGroup = (dateStr: string) => {
    const target = groupRefs.current[dateStr]
    if (!target) return
    const stickyBottom = calendarStickyRef.current?.getBoundingClientRect().bottom ?? 0
    window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - stickyBottom, behavior: 'smooth' })
  }

  // 1クリック → 明細へスクロール、ダブルクリック → 追加ダイアログ
  const handleDayClick = (dateStr: string) => {
    if (lastClickedDateRef.current === dateStr && clickTimerRef.current) {
      clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
      lastClickedDateRef.current = null
      openDialog(dateStr)
    } else {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
      lastClickedDateRef.current = dateStr
      clickTimerRef.current = setTimeout(() => {
        clickTimerRef.current = null
        lastClickedDateRef.current = null
        scrollToDateGroup(dateStr)
      }, 400)
    }
  }

  // 選んだ固定費の支出を、指定した年月にコピーして追加する。fixedCostIdは引き継ぐので、同じ繰り返しのまとまりとして扱われる。
  // 金額が毎回変わる固定費は金額未入力で追加される
  const copyFixedCostEntriesToMonth = (sourceEntries: Entry[], year: number, month: number) => {
    if (sourceEntries.length === 0) return
    const now = Date.now()
    const newEntries = sourceEntries.map((src, i) => buildFixedCostCopy(src, year, month, `${now}-${i}`, authUser?.uid))
    writeGroupData('entries', [...entries, ...newEntries])
  }

  // 先月の固定費のうち、指定した月には追加しないと決めたもの(解約したサブスクなど)を記録する。ルームで共有し、お知らせを出さなくする
  const skipFixedCosts = (year: number, month: number, seriesIds: string[]) => {
    if (seriesIds.length === 0) return
    const key = monthKeyOf(year, month)
    const merged = Array.from(new Set([...(fixedCostSkips[key] ?? []), ...seriesIds]))
    updateMeta({ fixedCostSkips: { [key]: merged } }, '固定費の「追加しない」の記録に失敗しました')
  }

  // 入力画面からの保存(既存のidなら置き換え、無ければ追加)
  const saveEntry = (entry: Entry) => {
    const exists = entries.some(e => e.id === entry.id)
    const updated = exists ? entries.map(e => (e.id === entry.id ? entry : e)) : [...entries, entry]
    writeGroupData('entries', updated)
    showSaveToast(entry, exists, updated)
  }

  // 保存したときのひとこと。今日の分なら「何件目」や「何日連続」を添えて、記録するのを少し楽しくする
  const showSaveToast = (entry: Entry, isEdit: boolean, updated: Entry[]) => {
    const emoji = [...categories, ...DEFAULT_FIXED_CATEGORIES].find(c => c.id === entry.categoryId)?.emoji ?? '📌'
    const amountText = `${entry.amount.toLocaleString()}円 記録しました`
    let content: SaveToastContent
    if (isEdit) {
      content = { emoji, title: '保存しました' }
    } else if (isPendingEntry(entry)) {
      content = { emoji, title: 'メモを保存しました', sub: '金額はあとで入力してね' }
    } else if (entry.date === todayStr) {
      const records = updated.filter(e => !isFixedCostEntry(e))
      const streak = getRecordStreak(records.map(e => e.date), todayStr)
      const todayCount = records.filter(e => e.date === todayStr).length
      content = { emoji, title: amountText, sub: streak >= 2 ? `${streak}日連続で記録中 🔥` : `今日${todayCount}件目の記録` }
    } else {
      const [, m, d] = entry.date.split('-').map(Number)
      content = { emoji, title: amountText, sub: `${m}月${d}日に追加` }
    }
    setSaveToast(prev => ({ content, n: (prev?.n ?? 0) + 1 }))
  }
  const hideSaveToast = useCallback(() => setSaveToast(null), [])

  const deleteEntry = (id: string) => {
    writeGroupData('entries', entries.filter(e => e.id !== id))
  }

  const toggleEntrySettled = (id: string) => {
    writeGroupData('entries', entries.map(e => (e.id === id ? { ...e, warikanSettled: !e.warikanSettled } : e)))
  }

  // 指定した期間の未精算をまとめて精算済みにし、実際に発生した送金(誰が誰にいくら)を記録として残す
  const settlePeriod = (start: string, end: string, periodKey: string) => {
    // 金額未入力の事前入力は精算できないので対象外(未精算のまま残す)
    const targets = entries.filter(e => e.warikan && !e.warikanSettled && !isPendingEntry(e) && e.date >= start && e.date <= end)
    if (targets.length === 0) return
    const transfers = computeSettlementSummary(targets)
    const newSettlements: Settlement[] = transfers.map((t, i) => ({
      id: `${Date.now()}-${i}`,
      date: todayStr,
      from: t.from,
      to: t.to,
      amount: t.amount,
      periodKey,
    }))
    const updatedEntries = entries.map(e =>
      targets.some(t => t.id === e.id) ? { ...e, warikanSettled: true } : e
    )
    writeGroupData('entries', updatedEntries)
    if (newSettlements.length > 0) writeGroupData('settlements', [...settlements, ...newSettlements])
  }

  // 割り勘の精算とは別に、手渡しなどのお金の受け渡しを手動で記録する(支出の精算済み状態には影響しない)
  const addSettlement = (fields: Pick<Settlement, 'date' | 'from' | 'to' | 'amount' | 'periodKey'>) => {
    writeGroupData('settlements', [...settlements, { id: String(Date.now()), ...fields }])
  }

  // 精算履歴の記録ミスを修正・取り消しできるようにする(対象の支出の精算済み状態には影響しない)
  const updateSettlement = (id: string, fields: Pick<Settlement, 'date' | 'from' | 'to' | 'amount'>) => {
    writeGroupData('settlements', settlements.map(s => (s.id === id ? { ...s, ...fields } : s)))
  }

  const deleteSettlement = (id: string) => {
    writeGroupData('settlements', settlements.filter(s => s.id !== id))
  }

  const updateCategories = (updated: Category[]) => {
    writeGroupData('categories', updated)
  }

  const updateSettlementDay = (day: number) => {
    updateMeta({ settlementDay: day }, '精算日の更新に失敗しました')
  }

  const renameRoom = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    updateMeta({ name: trimmed }, 'ルーム名の変更に失敗しました')
  }

  const regenerateInviteCode = async () => {
    if (!activeGroupId) return
    const ok = await askConfirm({
      title: '招待コードを再発行しますか？',
      message: '今のコードは使えなくなります。',
      confirmLabel: '再発行',
      danger: true,
    })
    if (!ok) return
    try {
      let newCode = ''
      for (let i = 0; i < 5; i++) {
        const candidate = generateInviteCode()
        const codeSnap = await getDoc(doc(db, 'inviteCodes', candidate))
        if (!codeSnap.exists()) { newCode = candidate; break }
      }
      if (!newCode) throw new Error('招待コードの発行に失敗しました')
      const oldCode = displayInviteCode
      await setDoc(doc(db, 'inviteCodes', newCode), { groupId: activeGroupId })
      await setDoc(doc(db, 'groups', activeGroupId, 'data', 'meta'), { inviteCode: newCode }, { merge: true })
      if (oldCode) await deleteDoc(doc(db, 'inviteCodes', oldCode)).catch(() => {})
    } catch (err) {
      console.error('招待コードの再発行に失敗しました', err)
      await askConfirm({ title: '招待コードの再発行に失敗しました', message: '時間をおいてもう一度お試しください。', alertOnly: true })
    }
  }

  const updateTodos = (updated: Todo[]) => {
    writeGroupData('todos', updated)
  }

  const updateSettleChecks = (updated: SettleCheckItem[]) => {
    writeGroupData('settleChecks', updated)
  }

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1) }
    else setCurrentMonth(currentMonth - 1)
    setMonthSlide(s => ({ dir: 'prev', n: s.n + 1 }))
  }

  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1) }
    else setCurrentMonth(currentMonth + 1)
    setMonthSlide(s => ({ dir: 'next', n: s.n + 1 }))
  }

  const yearOptions = Array.from(new Set([
    ...Array.from({ length: 8 }, (_, i) => today.getFullYear() - 6 + i),
    currentYear,
  ])).sort((a, b) => a - b)

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`

  // 固定費としてマークされた支出はカレンダー上には表示しない(固定費タブ・精算・レポートには表示される)
  const calendarEntries = entries.filter(e => !isFixedCostEntry(e))

  // 「今月の支出」は精算日(締め日)を基準にした期間で集計する(精算日=1ならカレンダー月と同じ)
  const currentPeriod = getPeriodRange(currentYear, currentMonth, settlementDay)
  const totalExpense = calendarEntries
    .filter(e => isInPeriod(e.date, currentPeriod) && e.type === 'expense')
    .reduce((sum, e) => sum + e.amount, 0)

  // 未精算も「今月の支出」「固定費」と同じ精算期間の分だけを集計する(固定費の割り勘も含む)
  const unsettledTotal = entries
    .filter(e => e.warikan && !e.warikanSettled && isInPeriod(e.date, currentPeriod))
    .reduce((sum, e) => sum + e.amount, 0)

  const fixedCostTotal = entries
    .filter(e => isFixedCostEntry(e) && e.type === 'expense' && isInPeriod(e.date, currentPeriod))
    .reduce((sum, e) => sum + e.amount, 0)

  const budgetSummary = getBudgetSummary(categories, calendarEntries, currentPeriod, todayStr)

  // 今月を表示中で、先月の固定費をまだ今月に追加していなければお知らせする(押すと固定費の画面へ)
  const isViewingThisMonth = currentYear === today.getFullYear() && currentMonth === today.getMonth()
  const pendingFixedCostCount = isViewingThisMonth
    ? getFixedCostCopyCandidates(entries, currentYear, currentMonth, fixedCostSkips).length
    : 0

  // 月内の明細(日付ごとにグルーピング、新しい日付順)
  const monthEntries = calendarEntries.filter(e => e.date.startsWith(monthPrefix))
  const groupDates = Array.from(new Set(monthEntries.map(e => e.date)))
    .sort((a, b) => b.localeCompare(a))

  const navTitle: Record<NavTab, string> = {
    calendar: 'カレンダー',
    manage: '固定費',
    report: 'レポート',
    warikan: '精算',
    todo: 'やることリスト',
    menu: 'メニュー',
  }

  const displayInviteCode = metaInviteCode || activeRoom?.inviteCode || ''

  if (!authChecked) return null
  if (!authUser) return <LoginPage />
  if (!userRoomsChecked) return null
  if (!activeGroupId) return <RoomGate currentUser={authUser} />
  if (addingRoom) {
    return (
      <RoomGate
        currentUser={authUser}
        defaultNickname={myDisplayName}
        onDone={() => setAddingRoom(false)}
        onCancel={() => setAddingRoom(false)}
      />
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-black flex flex-col">
      {/* Header */}
      <header className="bg-white/70 dark:bg-black/50 backdrop-blur-xl backdrop-saturate-150 shadow-sm dark:shadow-none dark:border-b dark:border-white/10 px-4 py-3 sticky top-0 z-10 flex items-center justify-between flex-shrink-0">
        <div className="w-10 flex items-center">
          <button
            onClick={() => setRoomListOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400 transition-colors"
            aria-label="ルーム一覧"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
              <polyline points="9 22 9 12 15 12 15 22"/>
            </svg>
          </button>
        </div>
        {/* カレンダーでは題名の代わりに月の切り替えを置き、カレンダーの縦幅を節約する */}
        {activeNav === 'calendar' ? (
          <div className="flex-1 min-w-0 flex items-center justify-center">
            <button
              onClick={prevMonth}
              className="w-7 h-7 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-2xl leading-none text-gray-600 dark:text-gray-300"
              aria-label="前の月"
            >
              ‹
            </button>
            <div className="relative">
              <button
                onClick={() => setYearMonthPickerOpen(o => !o)}
                className="px-2 py-1 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-lg font-bold text-gray-800 dark:text-gray-100 whitespace-nowrap transition-colors"
              >
                {currentYear}年{currentMonth + 1}月
              </button>
              {yearMonthPickerOpen && (
                <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-lg px-3 py-2">
                  <select
                    value={currentYear}
                    onChange={e => setCurrentYear(Number(e.target.value))}
                    className="bg-transparent text-base font-bold text-gray-800 dark:text-gray-100 focus:outline-none"
                  >
                    {yearOptions.map(y => (
                      <option key={y} value={y}>{y}年</option>
                    ))}
                  </select>
                  <select
                    value={currentMonth}
                    onChange={e => setCurrentMonth(Number(e.target.value))}
                    className="bg-transparent text-base font-bold text-gray-800 dark:text-gray-100 focus:outline-none"
                  >
                    {Array.from({ length: 12 }, (_, i) => i).map(m => (
                      <option key={m} value={m}>{m + 1}月</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <button
              onClick={nextMonth}
              className="w-7 h-7 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-2xl leading-none text-gray-600 dark:text-gray-300"
              aria-label="次の月"
            >
              ›
            </button>
          </div>
        ) : (
          <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100">{navTitle[activeNav]}</h1>
        )}
        {/* 設定はメニューの中にまとめたので、右側はメニューのボタンだけ(左右を同じ幅にして真ん中を中央にそろえる) */}
        <div className="w-10 flex items-center justify-end">
          <button
            onClick={() => {
              setDialog(null)
              if (activeNav === 'menu') setActiveNav(lastNav)
              else openMenu()
            }}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
              activeNav === 'menu'
                ? 'bg-gray-100 dark:bg-gray-800 text-blue-500'
                : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400'
            }`}
            aria-label="メニュー"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
        </div>
      </header>

      {/* ページコンテンツ */}
      {/* overflow-x-clip：横のはみ出しを隠しつつ、スクロール領域を作らない(作るとカレンダーの sticky 固定が効かなくなる) */}
      <main className="flex-1 overflow-x-clip pb-[calc(4rem+env(safe-area-inset-bottom))] relative">

      {activeNav === 'manage' && (
        <ManagePage
          entries={entries}
          members={members}
          myDisplayName={myDisplayName}
          onOpenEntry={openEditEntry}
          onAddNew={dateStr => openDialog(dateStr, true)}
          onCopyToMonth={copyFixedCostEntriesToMonth}
          fixedCostSkips={fixedCostSkips}
          onSkipFixedCosts={skipFixedCosts}
        />
      )}
      {activeNav === 'report' && (
        <ReportPage
          entries={entries}
          categories={categories}
          onUpdateCategories={updateCategories}
          settlementDay={settlementDay}
        />
      )}
      {activeNav === 'warikan' && (
        <WarikanListPage
          entries={entries}
          categories={categories}
          settlementDay={settlementDay}
          settlements={settlements}
          members={members}
          myDisplayName={myDisplayName}
          onToggleSettled={toggleEntrySettled}
          onSettlePeriod={settlePeriod}
          onOpenEntry={openEditEntry}
          onAddSettlement={addSettlement}
          onUpdateSettlement={updateSettlement}
          onDeleteSettlement={deleteSettlement}
        />
      )}
      {activeNav === 'todo' && (
        <>
          <TodoPage
            todos={todos}
            onUpdate={updateTodos}
            displayName={myDisplayName}
            members={members}
          />
          <SettleCheckCard
            items={settleChecks}
            onUpdate={updateSettleChecks}
            members={members}
            myDisplayName={myDisplayName}
            settlementDay={settlementDay}
          />
        </>
      )}
      {/* メニュー：右からスライドインするパネルとして常時マウントし、開閉をtransformで表現する */}
      <div
        className={`absolute inset-0 z-20 overflow-y-auto bg-gray-50 dark:bg-black transition-transform duration-300 ease-out ${
          activeNav === 'menu' ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
      >
        <MenuPage
          roomName={roomName}
          roomInviteCode={displayInviteCode}
          roomPassphrase={activeRoom?.passphrase ?? ''}
          displayName={myDisplayName}
          photoURL={authUser.photoURL ?? undefined}
          onRenameDisplayName={renameDisplayName}
          onLeaveRoom={leaveRoom}
          onOpenSettings={() => setSettingsInfoOpen(true)}
          participants={participants}
        />
      </div>

      {activeNav === 'calendar' && <>
      {/* カレンダーはヘッダーの下に固定し、その下(サマリー・予算・明細)だけをスクロールさせる(月の切り替えはヘッダーにある) */}
      <div ref={calendarStickyRef} className="sticky top-16 z-[9] bg-white dark:bg-black shadow-sm dark:shadow-none dark:border-b dark:border-gray-800">
      {/* お知らせはヘッダーとカレンダーの間に出す(固定部分に入れて、スクロールしても見えるようにする) */}
      {pendingFixedCostCount > 0 && (
        <button
          type="button"
          onClick={() => setActiveNav('manage')}
          className="w-full flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/50 text-left"
        >
          <InfoIcon className="text-blue-500" />
          {/* お知らせ全体がボタン(押すと固定費の画面へ移る) */}
          <span className="flex-1 min-w-0 truncate text-xs text-blue-700 dark:text-blue-300">
            先月の固定費が{pendingFixedCostCount}件、まだ追加されていません
          </span>
        </button>
      )}
      <MonthCalendar
        year={currentYear}
        month={currentMonth}
        entries={calendarEntries}
        todayStr={todayStr}
        slide={monthSlide}
        onDayClick={handleDayClick}
        onPrevMonth={prevMonth}
        onNextMonth={nextMonth}
      />
      </div>

      {/* サマリーバー */}
      <div className="grid grid-cols-3 divide-x divide-gray-200 dark:divide-gray-800 bg-gray-50 dark:bg-gray-900/60 border-y border-gray-200 dark:border-gray-800 py-3">
        <div className="text-center">
          <div className="text-xs text-gray-400 dark:text-gray-500 mb-1">今月の支出</div>
          <div className="text-sm font-bold text-red-500">{totalExpense.toLocaleString()}円</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-400 dark:text-gray-500 mb-1">固定費</div>
          <div className="text-sm font-bold text-gray-600 dark:text-gray-300">{fixedCostTotal.toLocaleString()}円</div>
        </div>
        <div className="text-center">
          <div className="text-xs text-gray-400 dark:text-gray-500 mb-1">未精算</div>
          <div className="text-sm font-bold text-orange-500">{unsettledTotal.toLocaleString()}円</div>
        </div>
      </div>

      {/* 予算の残り */}
      <BudgetGauge summary={budgetSummary} />

      {/* 月内の明細(日付ごとにグルーピング) */}
      <div className="bg-white dark:bg-black divide-y divide-gray-100 dark:divide-gray-800">
        {groupDates.map(dateStr => {
          const [y, m, d] = dateStr.split('-').map(Number)
          const dowIdx = new Date(y, m - 1, d).getDay()
          const dow = DAYS_OF_WEEK[dowIdx]
          const dowColor = dowIdx === 0 ? 'text-red-500' : dowIdx === 6 ? 'text-blue-500' : 'text-gray-400 dark:text-gray-500'
          const dayEntries = monthEntries.filter(e => e.date === dateStr)
          const dayExpense = dayEntries.filter(e => e.type === 'expense').reduce((s, e) => s + e.amount, 0)
          const isToday = dateStr === todayStr

          return (
            <div key={dateStr} ref={el => { groupRefs.current[dateStr] = el }}>
              {/* 今日の見出しは薄い青で目立たせ、スクロールしても今日の位置がすぐ分かるようにする */}
              <div className={`flex items-center justify-between px-4 py-2 ${
                isToday ? 'bg-blue-50 dark:bg-blue-950/40' : 'bg-gray-50 dark:bg-gray-900/60'
              }`}>
                <span className={`text-sm font-semibold ${isToday ? 'text-blue-700 dark:text-blue-300' : 'text-gray-700 dark:text-gray-200'}`}>
                  {/* 年はヘッダーの年月で分かるので省く */}
                  {isToday && <span className="mr-1.5 text-[10px] font-bold text-white bg-blue-500 px-1.5 py-0.5 rounded-md align-middle">今日</span>}
                  {m}月{d}日<span className={`ml-1 font-normal ${dowColor}`}>({dow})</span>
                </span>
                <span className="flex items-center gap-2">
                  {dayExpense > 0 && (
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                      {dayExpense.toLocaleString()}円
                    </span>
                  )}
                  {/* この日付で支出を追加 */}
                  <button
                    type="button"
                    onClick={() => openDialog(dateStr)}
                    className="w-6 h-6 flex items-center justify-center text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-xl leading-none transition-colors"
                    aria-label={`${m}月${d}日に追加`}
                  >
                    +
                  </button>
                </span>
              </div>

              {dayEntries.map(entry => {
                const cat = categories.find(c => c.id === entry.categoryId)
                return (
                  // 右にスワイプすると「コピー」(同じ内容を今日の日付で入力画面に開く)
                  <SwipeableRow
                    key={entry.id}
                    open={swipeOpenId === entry.id}
                    onOpenChange={open => setSwipeOpenId(open ? entry.id : null)}
                    actionLabel="コピー"
                    onAction={() => openCopyEntry(entry)}
                  >
                  <button
                    onClick={() => openEditEntry(entry)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-900 text-left"
                  >
                    <span className="relative text-xl flex-shrink-0">
                      {cat?.emoji ?? '📌'}
                      {/* 前回開いた後に相手が追加した支出には、絵文字の右上に青い点を付ける */}
                      {lastSeen && isNewFromOthers(entry, authUser.uid, lastSeen.at) && (
                        <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-white dark:ring-black" aria-label="新着" />
                      )}
                    </span>
                    {/* 何の支出かは、メモがあればメモ、無ければカテゴリ名で出す(カテゴリは絵文字で分かるので重ねて出さない)。
                        カテゴリ名は長押し・マウスを乗せたときに確認できる */}
                    <span
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-sm font-medium text-gray-800 dark:text-gray-100"
                      title={cat?.name ?? '未分類'}
                    >
                      <span className="truncate">{entry.memo || (cat?.name ?? '未分類')}</span>
                      {entry.warikan && entry.paidBy && (
                        <span className={`text-xs px-1.5 py-0.5 rounded-md flex-shrink-0 ${getMemberBadgeClass(entry.paidBy, members)}`}>
                          {entry.paidBy}
                        </span>
                      )}
                    </span>
                    {isPendingEntry(entry) ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-red-500 flex-shrink-0">
                        <PendingIcon />
                        金額未入力
                      </span>
                    ) : (
                      // 均等でない割り勘は、金額の下に負担額を2行目として出す(左側の名前欄を圧迫しないように)
                      <span className="flex flex-col items-end flex-shrink-0">
                        <span className="flex items-center gap-1.5">
                          {/* 精算済みは金額の左に緑のチェックマーク(金額は右そろえのまま、桁の位置は変わらない) */}
                          {entry.warikan && entry.warikanSettled && (
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" className="flex-shrink-0" role="img" aria-label="精算済み">
                              <title>精算済み</title>
                              <circle cx="12" cy="12" r="11" fill="#22c55e" />
                              <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                          {/* tabular-nums：数字を等幅にして、上下の行で金額の桁をそろえる */}
                          <span className="text-base font-bold text-gray-800 dark:text-gray-100 tabular-nums">
                            {entry.amount.toLocaleString()}円
                          </span>
                        </span>
                        {isUnevenSplit(entry) && (
                          <SplitSharesBadge entry={entry} myDisplayName={myDisplayName} className="mt-0.5 tabular-nums" />
                        )}
                      </span>
                    )}
                  </button>
                  </SwipeableRow>
                )
              })}
            </div>
          )
        })}

        {groupDates.length === 0 && (
          <div className="flex flex-col items-center py-10 text-gray-400 dark:text-gray-600">
            <span className="text-3xl mb-1">📭</span>
            <p className="text-sm">この月の記録はありません</p>
          </div>
        )}
      </div>

      </> /* end activeNav === 'calendar' */}

      </main>

      {/* 年月の選択を開いている間、外側を押したら閉じる。ヘッダーは backdrop-filter で fixed の基準になってしまうため、
          ヘッダーの外に置く(ヘッダーより下、カレンダーより上に重ねる) */}
      {yearMonthPickerOpen && (
        <div className="fixed inset-0 z-[9]" onClick={() => setYearMonthPickerOpen(false)} />
      )}

      {/* FAB (カレンダーのみ) */}
      {activeNav === 'calendar' && (
        <button
          onClick={() => openDialog(todayStr)}
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-6 w-14 h-14 bg-blue-500 hover:bg-blue-600 active:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center text-3xl font-light transition-colors z-10"
          aria-label="追加"
        >
          +
        </button>
      )}

      {saveToast && <SaveToast key={saveToast.n} content={saveToast.content} onDone={hideSaveToast} />}

      {/* 支出の追加・編集画面 */}
      {dialog && (
        <EntryDialog
          key={dialog.n}
          request={dialog.request}
          entries={entries}
          categories={categories}
          members={members}
          myDisplayName={myDisplayName}
          myUid={authUser.uid}
          warikanDefaults={warikanDefaults}
          onSave={saveEntry}
          onDelete={deleteEntry}
          onClose={() => setDialog(null)}
          onOpenSettings={openMenu}
        />
      )}

      {/* ボトムナビ(ホームインジケーターの safe area 分だけ下に余白を追加) */}
      <nav className="fixed bottom-0 inset-x-0 pb-[env(safe-area-inset-bottom)] bg-white/70 dark:bg-black/50 backdrop-blur-xl backdrop-saturate-150 border-t border-black/5 dark:border-white/10 z-20">
        <div className="h-16 flex items-center">
        {([
          {
            key: 'calendar' as NavTab,
            label: 'カレンダー',
            icon: (
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            ),
          },
          {
            key: 'manage' as NavTab,
            label: '固定費',
            icon: (
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2"/>
                <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
                <line x1="12" y1="12" x2="12" y2="16"/>
                <line x1="10" y1="14" x2="14" y2="14"/>
              </svg>
            ),
          },
          {
            key: 'report' as NavTab,
            label: 'レポート',
            icon: (
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="20" x2="18" y2="10"/>
                <line x1="12" y1="20" x2="12" y2="4"/>
                <line x1="6" y1="20" x2="6" y2="14"/>
              </svg>
            ),
          },
          {
            key: 'warikan' as NavTab,
            label: '精算',
            icon: (
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 3l4 4-4 4"/>
                <path d="M21 7H9"/>
                <path d="M7 21l-4-4 4-4"/>
                <path d="M3 17h12"/>
              </svg>
            ),
          },
          {
            key: 'todo' as NavTab,
            label: 'やること',
            icon: (
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11l3 3L22 4"/>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
            ),
          },
        ] as const).map(item => (
          <button
            key={item.key}
            onClick={() => { setDialog(null); setActiveNav(item.key) }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              activeNav === item.key
                ? 'text-blue-500'
                : 'text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300'
            }`}
          >
            {item.icon}
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        ))}
        </div>
      </nav>

      <SettingsInfoModal
        open={settingsInfoOpen}
        onClose={() => setSettingsInfoOpen(false)}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        warikanDefaults={warikanDefaults}
        onUpdateWarikanDefaults={saveWarikanDefaults}
        categories={categories}
        onUpdateCategories={updateCategories}
        settlementDay={settlementDay}
        onUpdateSettlementDay={updateSettlementDay}
        roomName={roomName}
        onRenameRoom={renameRoom}
        inviteCode={displayInviteCode}
        onRegenerateInviteCode={regenerateInviteCode}
      />
      <RoomListModal
        open={roomListOpen}
        onClose={() => setRoomListOpen(false)}
        rooms={userRooms?.rooms ?? []}
        mainRoomId={activeGroupId}
        onSwitchRoom={switchRoom}
        onAddRoom={() => { setRoomListOpen(false); setAddingRoom(true) }}
      />
    </div>
  )
}
