'use client'

import { useRef } from 'react'
import type { Entry } from '../types'
import { isPendingEntry } from '../../lib/pendingEntry'
import PendingIcon from './PendingIcon'

export const DAYS_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土']

export type MonthSlide = { dir: 'prev' | 'next' | null; n: number }

interface Props {
  year: number
  month: number // 0始まり
  entries: Entry[] // カレンダーに出す支出(固定費は除外済み)
  todayStr: string
  slide: MonthSlide
  onDayClick: (dateStr: string) => void
  onPrevMonth: () => void
  onNextMonth: () => void
}

type WeekCell = { day: number | null; dateStr: string | null }

// 月のカレンダー(日付と、その日の支出合計)。横スワイプで前後の月へ移動する
export default function MonthCalendar({ year, month, entries, todayStr, slide, onDayClick, onPrevMonth, onNextMonth }: Props) {
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`

  const getEntriesForDay = (day: number) =>
    entries.filter(e => e.date === `${monthPrefix}-${String(day).padStart(2, '0')}`)

  // 週ごとのセル配列(週単位のグリッドで描画するため)
  const weekCount = Math.ceil((firstDay + daysInMonth) / 7)
  const weeks: WeekCell[][] = Array.from({ length: weekCount }, (_, w) =>
    Array.from({ length: 7 }, (_, c) => {
      const day = w * 7 + c - firstDay + 1
      return day >= 1 && day <= daysInMonth
        ? { day, dateStr: `${monthPrefix}-${String(day).padStart(2, '0')}` }
        : { day: null, dateStr: null }
    })
  )

  // カレンダー上の横スワイプで月を切り替える(左へ払うと次の月、右へ払うと前の月)。
  // 縦スクロールと区別するため、横に50px以上かつ縦の移動より十分大きいときだけ反応する
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    swipeStartRef.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
  }
  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0) onNextMonth()
    else onPrevMonth()
  }

  return (
    // touch-manipulation：iOS のダブルタップ拡大を抑止
    <div
      className="bg-white dark:bg-black touch-manipulation overflow-hidden"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* 曜日ヘッダー */}
      <div className="grid grid-cols-7 divide-x divide-gray-200 dark:divide-gray-700 border-b border-gray-200 dark:border-gray-700">
        {DAYS_OF_WEEK.map((day, i) => (
          <div
            key={day}
            className={`text-center text-xs font-medium py-1 ${
              i === 0 ? 'text-red-500' : i === 6 ? 'text-blue-500' : 'text-gray-400 dark:text-gray-500'
            }`}
          >
            {day}
          </div>
        ))}
      </div>

      {/* 日付セル(週単位：日付 → 金額 の順)。前後の月へ移動したときは n を key にして作り直し、スライド表示する */}
      <div
        key={slide.n}
        className={slide.dir === 'next' ? 'calendar-slide-next' : slide.dir === 'prev' ? 'calendar-slide-prev' : ''}
      >
        {weeks.map((week, wi) => (
          <div
            key={wi}
            className={`relative pb-1.5 ${wi > 0 ? 'border-t border-gray-200 dark:border-gray-700' : ''}`}
          >
            {/* 縦の罫線(週全体で途切れないよう別レイヤーで描画)
                兼 日付セル全体のクリック領域(日付と金額の間の余白を押しても反応させる) */}
            <div className="absolute inset-0 grid grid-cols-7 divide-x divide-gray-200 dark:divide-gray-700">
              {week.map((cell, ci) => (
                <div
                  key={ci}
                  onClick={cell.dateStr ? () => onDayClick(cell.dateStr!) : undefined}
                  className={cell.dateStr ? 'cursor-pointer' : ''}
                />
              ))}
            </div>

            {/* 日付番号 */}
            <div className="grid grid-cols-7">
              {week.map((cell, ci) => {
                if (!cell.dateStr || cell.day === null) {
                  return <div key={`empty-${wi}-${ci}`} className="h-5" />
                }
                const isToday = cell.dateStr === todayStr
                const isFuture = cell.dateStr > todayStr
                const hasPending = getEntriesForDay(cell.day).some(isPendingEntry)
                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => onDayClick(cell.dateStr!)}
                    className="px-1 pt-0.5 flex items-center justify-between cursor-pointer"
                  >
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 text-xs font-semibold leading-none rounded-full ${
                        isToday
                          ? 'bg-gray-700 dark:bg-gray-200 text-white dark:text-gray-900'
                          : ci === 0 ? 'text-red-500' : ci === 6 ? 'text-blue-500' : 'text-gray-700 dark:text-gray-200'
                      } ${isFuture ? 'opacity-40' : ''}`}
                    >
                      {cell.day}
                    </span>
                    {/* 金額未入力(事前入力)がある日は日付の右端にインフォアイコンを出す(未来日でも薄くしない) */}
                    {hasPending && <PendingIcon size={12} />}
                  </div>
                )
              })}
            </div>

            {/* 金額：支出が無い日も高さを揃えるため常に確保 */}
            <div className="grid grid-cols-7 mt-1">
              {week.map((cell, ci) => {
                if (!cell.dateStr || cell.day === null) {
                  return <div key={`empty-amt-${wi}-${ci}`} className="h-3" />
                }
                const isFuture = cell.dateStr > todayStr
                const dayExpenseTotal = getEntriesForDay(cell.day)
                  .filter(e => e.type === 'expense')
                  .reduce((s, e) => s + e.amount, 0)
                return (
                  <div
                    key={`${cell.dateStr}-amt`}
                    onClick={() => onDayClick(cell.dateStr!)}
                    className={`px-1.5 h-3 cursor-pointer flex items-center justify-end ${isFuture ? 'opacity-40' : ''}`}
                  >
                    {dayExpenseTotal > 0 && (
                      <span className="text-[10px] text-orange-500 leading-none">
                        {dayExpenseTotal.toLocaleString()}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
