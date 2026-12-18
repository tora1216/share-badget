'use client'

import { useState } from 'react'
import type { SettleCheckItem } from '../types'
import { getPeriodKey } from '../../lib/period'
import { getMemberBadgeClass } from '../../lib/memberColor'
import { useConfirm } from './ConfirmDialog'

interface Props {
  items: SettleCheckItem[]
  onUpdate: (items: SettleCheckItem[]) => void
  members: string[]
  myDisplayName: string
  settlementDay: number
}

const shiftPeriodKey = (key: string, diff: number) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + diff, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// 精算前に各自が確認する明細(PayPay・クレジットカードなど)のチェックリスト。チェックは精算期間ごとに付け直す
export default function SettleCheckCard({ items, onUpdate, members, myDisplayName, settlementDay }: Props) {
  const today = new Date()
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const [periodKey, setPeriodKey] = useState(() => getPeriodKey(todayStr, settlementDay))
  const [owner, setOwner] = useState(myDisplayName)
  const [label, setLabel] = useState('')
  const askConfirm = useConfirm()

  const [year, month] = periodKey.split('-').map(Number)
  // 参加中メンバーの順に並べ、ルームを抜けた人の項目も消さずに末尾に出す
  const owners = [...members, ...new Set(items.map(i => i.owner).filter(o => !members.includes(o)))]
    .filter(o => items.some(i => i.owner === o))

  const toggle = (id: string) => {
    onUpdate(items.map(i => {
      if (i.id !== id) return i
      const checked = i.checkedPeriods.includes(periodKey)
      return { ...i, checkedPeriods: checked ? i.checkedPeriods.filter(p => p !== periodKey) : [...i.checkedPeriods, periodKey] }
    }))
  }

  const add = () => {
    const trimmed = label.trim()
    const target = owner || myDisplayName
    if (!trimmed || !target) return
    onUpdate([...items, { id: Date.now().toString(), owner: target, label: trimmed, checkedPeriods: [] }])
    setLabel('')
  }

  const remove = async (item: SettleCheckItem) => {
    if (!(await askConfirm({ title: `「${item.label}」を削除しますか？`, confirmLabel: '削除', danger: true }))) return
    onUpdate(items.filter(i => i.id !== item.id))
  }

  return (
    <div className="px-4 pt-2 pb-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm">
        <div className="flex items-center justify-between px-4 py-3 gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-lg flex-shrink-0">🧾</span>
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">精算チェック</span>
          </div>
          <div className="flex items-center flex-shrink-0">
            <button
              type="button"
              onClick={() => setPeriodKey(k => shiftPeriodKey(k, -1))}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-lg text-gray-500 dark:text-gray-400"
              aria-label="前の月"
            >
              ‹
            </button>
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 px-1">{year}年{month}月分</span>
            <button
              type="button"
              onClick={() => setPeriodKey(k => shiftPeriodKey(k, 1))}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-lg text-gray-500 dark:text-gray-400"
              aria-label="次の月"
            >
              ›
            </button>
          </div>
        </div>

        <div className="px-4 pb-4 flex items-center gap-2">
          <select
            value={owner}
            onChange={e => setOwner(e.target.value)}
            className="flex-shrink-0 max-w-[6rem] border border-gray-200 dark:border-gray-700 rounded-xl px-2 py-2.5 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
            aria-label="確認する人"
          >
            {(members.length > 0 ? members : [myDisplayName]).map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <input
            type="text"
            placeholder="例)PayPay、楽天カード..."
            value={label}
            onChange={e => setLabel(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') add() }}
            className="flex-1 min-w-0 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 placeholder-gray-400"
          />
          <button
            type="button"
            onClick={add}
            disabled={!label.trim()}
            className="flex-shrink-0 flex items-center gap-1 px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 text-white text-sm font-semibold transition-colors"
          >
            <span>+</span> 追加
          </button>
        </div>

        <div className="px-4 pb-4">
          {owners.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-600 text-center py-6">
              精算の前に確認する明細(PayPay・クレジットカードなど)を<br />人ごとに登録しておけます
            </p>
          ) : (
            <div className="space-y-4">
              {owners.map(o => {
                const ownItems = items.filter(i => i.owner === o)
                const doneCount = ownItems.filter(i => i.checkedPeriods.includes(periodKey)).length
                const allDone = doneCount === ownItems.length
                return (
                  <div key={o}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs px-1.5 py-0.5 rounded-md ${getMemberBadgeClass(o, members)}`}>{o}</span>
                      <span className={`text-xs font-semibold ${allDone ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}`}>
                        {allDone ? '✓ 確認済み' : `${doneCount}/${ownItems.length}`}
                      </span>
                    </div>
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                      {ownItems.map(item => {
                        const checked = item.checkedPeriods.includes(periodKey)
                        return (
                          <div key={item.id} className="flex items-center gap-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => toggle(item.id)}
                              className="flex items-center gap-3 flex-1 min-w-0 text-left"
                            >
                              <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                                checked ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 dark:border-gray-600'
                              }`}>
                                {checked && <span className="text-xs leading-none">✓</span>}
                              </span>
                              <span className={`text-sm truncate ${checked ? 'text-gray-400 dark:text-gray-500 line-through' : 'text-gray-800 dark:text-gray-100'}`}>
                                {item.label}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(item)}
                              className="text-gray-300 dark:text-gray-600 hover:text-red-400 flex-shrink-0 transition-colors"
                              aria-label="削除"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                <line x1="10" y1="11" x2="10" y2="17"/>
                                <line x1="14" y1="11" x2="14" y2="17"/>
                              </svg>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
