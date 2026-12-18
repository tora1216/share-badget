'use client'

import { useState } from 'react'
import type { Entry, Category, WarikanSplitMethod } from '../types'
import { DEFAULT_FIXED_CATEGORIES } from '../types'
import { computeSplits, deriveRatios } from '../../lib/warikan'
import { isFixedCostEntry } from '../../lib/fixedCost'
import { isPendingEntry } from '../../lib/pendingEntry'
import { getMemoSuggestions } from '../../lib/memoSuggestions'
import type { WarikanDefaults } from '../../lib/settings'

// 入力画面を開く要求。新規追加(日付・固定費かどうか)か、既存の支出の編集
export type EntryDialogRequest =
  | { kind: 'new'; date: string; fixedCost: boolean }
  | { kind: 'edit'; entry: Entry }

interface Props {
  request: EntryDialogRequest
  entries: Entry[]
  categories: Category[]
  members: string[]
  myDisplayName: string
  warikanDefaults: WarikanDefaults
  onSave: (entry: Entry) => void
  onDelete: (id: string) => void
  onClose: () => void
  onOpenSettings: () => void // 「設定から追加」で入力画面を閉じたあとに設定(メニュー)を開く
}

interface FormState {
  date: string
  amount: string
  memo: string
  categoryId: string
  warikan: boolean
  paidBy: string
  participants: string[]
  settled: boolean
  splitMethod: WarikanSplitMethod
  ratios: Record<string, number>
  splits: Record<string, number>
}

const firstExpenseCategoryId = (fixedCost: boolean, categories: Category[]) =>
  (fixedCost ? DEFAULT_FIXED_CATEGORIES : categories).find(c => c.type === 'expense')?.id ?? ''

function buildInitialForm(request: EntryDialogRequest, categories: Category[], members: string[], myDisplayName: string, defaults: WarikanDefaults): FormState {
  if (request.kind === 'edit') {
    const e = request.entry
    const participants = e.warikanParticipants ?? members
    const splitMethod = e.warikanSplitMethod ?? 'equal'
    const splits = e.warikanSplits ?? {}
    return {
      date: e.date,
      amount: isPendingEntry(e) ? '' : String(e.amount),
      memo: e.memo,
      categoryId: e.categoryId,
      warikan: e.warikan ?? false,
      paidBy: e.paidBy ?? '',
      participants,
      settled: e.warikanSettled ?? false,
      splitMethod,
      // 比率を保存していなかった頃の支出は、保存済みの負担額から比率を逆算して表示する
      ratios: e.warikanRatios ?? (splitMethod === 'ratio' ? deriveRatios(participants, splits) : {}),
      // 保存済みの負担額をそのまま使う(開いただけで計算し直して値が変わらないように)
      splits,
    }
  }
  return {
    date: request.date,
    amount: '',
    memo: '',
    categoryId: firstExpenseCategoryId(request.fixedCost, categories),
    warikan: defaults.defaultOn,
    paidBy: defaults.defaultOn ? myDisplayName : '',
    participants: members,
    settled: false,
    splitMethod: defaults.splitMethod,
    ratios: {},
    splits: computeSplits(defaults.splitMethod, 0, members, {}, {}),
  }
}

// 編集中の支出が開いた時点から変更されているかを判定するための比較用文字列
const snapshotOf = (f: FormState) => JSON.stringify({
  ...f,
  amount: f.amount.trim(),
  participants: f.warikan ? f.participants : null,
  splitMethod: f.warikan ? f.splitMethod : null,
  ratios: f.warikan && f.splitMethod === 'ratio' ? f.ratios : null,
  splits: f.warikan ? f.splits : null,
  paidBy: f.warikan ? f.paidBy : null,
  settled: f.warikan ? f.settled : null,
})

// 支出の追加・編集画面(下から出るシート)
export default function EntryDialog({ request, entries, categories, members, myDisplayName, warikanDefaults, onSave, onDelete, onClose, onOpenSettings }: Props) {
  const [initial] = useState(() => buildInitialForm(request, categories, members, myDisplayName, warikanDefaults))
  const [form, setForm] = useState<FormState>(initial)
  // 編集中の変更を保存せずに閉じようとしたときの確認(閉じた後に実行する処理を保持)
  const [closeConfirm, setCloseConfirm] = useState<{ after?: () => void } | null>(null)

  const editingEntry = request.kind === 'edit' ? request.entry : null
  const isFixedCost = request.kind === 'edit' ? isFixedCostEntry(request.entry) : request.fixedCost
  const update = (fields: Partial<FormState>) => setForm(f => ({ ...f, ...fields }))

  // 金額・比率・割り勘方法を変えたときだけ負担額を計算し直す(「金額指定」は手入力の値を残す)
  const recalc = (f: FormState): FormState =>
    f.warikan ? { ...f, splits: computeSplits(f.splitMethod, Number(f.amount) || 0, f.participants, f.ratios, f.splits) } : f

  const changeAmount = (amount: string) => setForm(f => recalc({ ...f, amount }))
  const changeRatio = (member: string, value: number) => setForm(f => recalc({ ...f, ratios: { ...f.ratios, [member]: value } }))
  const changeSplitMethod = (splitMethod: WarikanSplitMethod) => setForm(f => recalc({ ...f, splitMethod }))
  const toggleWarikan = () => setForm(f => recalc({
    ...f,
    warikan: !f.warikan,
    paidBy: !f.warikan ? myDisplayName : '',
    participants: members,
    settled: false,
    splitMethod: warikanDefaults.splitMethod,
    ratios: {},
    splits: {},
  }))

  // 金額指定での割り勘入力。2人で割り勘の場合、片方を入力したらもう片方に残額を自動入力する
  const changeSplitAmount = (member: string, raw: string) => {
    const value = raw === '' ? 0 : Number(raw) || 0
    setForm(f => {
      const splits = { ...f.splits, [member]: value }
      if (f.participants.length === 2) {
        const other = f.participants.find(p => p !== member)
        if (other) splits[other] = Math.max((Number(f.amount) || 0) - value, 0)
      }
      return { ...f, splits }
    })
  }

  const filteredCategories = (isFixedCost ? DEFAULT_FIXED_CATEGORIES : categories).filter(c => c.type === 'expense')

  // 入力中の金額(割り勘なら各メンバーの負担額の合計)。0(空欄)でもメモがあれば事前入力として保存できる
  const splitTotal = form.participants.reduce((s, m) => s + (form.splits[m] ?? 0), 0)
  const dialogAmount = form.warikan ? splitTotal : Number(form.amount)
  const isPendingInput = !(dialogAmount > 0) && form.memo.trim() !== ''
  const canSave = dialogAmount > 0 || form.memo.trim() !== ''

  const memoSuggestions = getMemoSuggestions(entries, {
    categoryId: form.categoryId,
    fixedCost: isFixedCost,
    query: form.memo,
    excludeEntryId: editingEntry?.id ?? null,
  })

  // 保存できたら true を返す(入力が不正で保存しなかった場合は false)
  const save = (): boolean => {
    const parsed = dialogAmount
    if (isNaN(parsed) || parsed < 0) return false
    // 金額が空欄でもメモがあれば「事前入力」(amount=0)として保存し、金額は後から入力してもらう
    if (parsed === 0 && !form.memo.trim()) return false
    const warikanFields = form.warikan
      ? {
          warikan: true as const,
          paidBy: form.paidBy,
          warikanParticipants: form.participants,
          warikanSettled: form.settled,
          warikanSplitMethod: form.splitMethod,
          warikanSplits: Object.fromEntries(form.participants.map(m => [m, form.splits[m] ?? 0])),
          warikanRatios: form.splitMethod === 'ratio'
            ? Object.fromEntries(form.participants.map(m => [m, form.ratios[m] ?? 50]))
            : undefined,
        }
      : {
          warikan: undefined,
          paidBy: undefined,
          warikanParticipants: undefined,
          warikanSettled: undefined,
          warikanSplitMethod: undefined,
          warikanSplits: undefined,
          warikanRatios: undefined,
        }
    const fields = { date: form.date, amount: parsed, memo: form.memo, categoryId: form.categoryId, type: 'expense' as const, ...warikanFields }
    if (editingEntry) {
      // 開いている間に他の人が変えた項目(精算済みなど)を巻き戻さないよう、最新の支出に入力内容を重ねる
      const latest = entries.find(e => e.id === editingEntry.id) ?? editingEntry
      // 既に固定費の繰り返しに属していればそのidを維持する
      const fixedCostId = isFixedCost ? (latest.fixedCostId ?? latest.id) : undefined
      onSave({ ...latest, ...fields, fixedCostId })
    } else {
      const id = Date.now().toString()
      onSave({ id, ...fields, fixedCostId: isFixedCost ? id : undefined })
    }
    onClose()
    return true
  }

  // 閉じる。編集中に変更があれば「保存しますか？」の確認を挟み、閉じた後に after を実行する
  const requestClose = (after?: () => void) => {
    if (editingEntry && snapshotOf(form) !== snapshotOf(initial)) {
      setCloseConfirm({ after })
      return
    }
    onClose()
    after?.()
  }

  const remove = () => {
    if (!editingEntry || !confirm('削除しますか？')) return
    onDelete(editingEntry.id)
    onClose()
  }

  const settingsLink = (
    <button onClick={() => requestClose(onOpenSettings)} className="text-blue-500 underline ml-1">
      設定から追加
    </button>
  )

  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 flex items-end justify-center z-30"
        onClick={e => { if (e.target === e.currentTarget) requestClose() }}
      >
        <div className="bg-white dark:bg-gray-900 rounded-t-2xl w-full max-w-lg px-6 pt-5 pb-10 shadow-xl max-h-[85dvh] overflow-y-auto overscroll-contain">
          <div className="w-10 h-1 bg-gray-200 dark:bg-gray-700 rounded-full mx-auto mb-4" />

          <h2 className="text-base font-semibold text-gray-800 dark:text-gray-100 mb-5">
            {editingEntry ? '支出を編集' : '支出を追加'}
          </h2>

          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-600 dark:text-gray-300 w-16 flex-shrink-0">日付</label>
              <input
                type="date"
                value={form.date}
                onChange={e => update({ date: e.target.value })}
                className="flex-1 min-w-0 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-600 dark:text-gray-300 w-16 flex-shrink-0">金額</label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="円"
                value={form.amount}
                onChange={e => changeAmount(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') save() }}
                className="flex-1 min-w-0 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-600 dark:text-gray-300 w-16 flex-shrink-0">メモ</label>
              <input
                type="text"
                placeholder="例：スーパー、外食...(任意)"
                value={form.memo}
                onChange={e => update({ memo: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') save() }}
                className="flex-1 min-w-0 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
              />
            </div>
            {memoSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pl-[76px] -mt-2">
                {memoSuggestions.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => update({ memo: s })}
                    className="max-w-full truncate px-2.5 py-1 rounded-full text-xs bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-gray-600 dark:text-gray-300 block mb-2">カテゴリ</label>
              {filteredCategories.length > 0 ? (
                <div className="grid grid-cols-5 gap-1.5">
                  {filteredCategories.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => update({ categoryId: c.id })}
                      className={`flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl border-2 transition-colors ${
                        form.categoryId === c.id
                          ? 'border-red-400 bg-red-50 dark:bg-red-950/40 dark:border-red-500'
                          : 'border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className="text-lg leading-none">{c.emoji}</span>
                      <span className={`text-[10px] font-medium leading-tight text-center ${
                        form.categoryId === c.id ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-300'
                      }`}>
                        {c.name}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400 py-2">カテゴリがありません。{settingsLink}</p>
              )}
            </div>

            {/* 割り勘 */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-600 dark:text-gray-300">割り勘</label>
                <button
                  type="button"
                  onClick={toggleWarikan}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    form.warikan ? 'bg-blue-500' : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                  aria-label="割り勘トグル"
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                    form.warikan ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </div>

              {form.warikan && (
                <div className="mt-4 space-y-4">
                  {/* 支払った人 */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-sm font-medium text-gray-600 dark:text-gray-300 flex-shrink-0">
                      支払った人(任意)
                    </label>
                    {form.participants.length > 0 ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        {form.participants.map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setForm(f => ({ ...f, paidBy: f.paidBy === m ? '' : m }))}
                            className={`px-3 py-1.5 rounded-full text-sm font-medium border-2 transition-colors ${
                              form.paidBy === m
                                ? 'border-green-400 bg-green-50 dark:bg-green-950/40 dark:border-green-500 text-green-600 dark:text-green-400'
                                : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 dark:text-gray-500">メンバーがいません。{settingsLink}</p>
                    )}
                  </div>

                  {/* 割り勘方法 */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <label className="text-sm font-medium text-gray-600 dark:text-gray-300">
                        割り勘方法
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setForm(f => ({ ...f, settled: !f.settled }))}
                          className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400"
                        >
                          <span className={`w-4 h-4 rounded flex items-center justify-center text-[10px] border-2 transition-colors ${
                            form.settled
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-gray-300 dark:border-gray-600'
                          }`}>
                            {form.settled && '✓'}
                          </span>
                          精算済
                        </button>
                        <div className="flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5">
                          {([
                            { key: 'equal', label: '均等' },
                            { key: 'ratio', label: '比率' },
                            { key: 'amount', label: '金額' },
                          ] as const).map(opt => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => changeSplitMethod(opt.key)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                form.splitMethod === opt.key
                                  ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
                                  : 'text-gray-500 dark:text-gray-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {form.participants.length > 0 ? (
                      <div className="space-y-2">
                        <div className="space-y-2">
                          {form.participants.map(m => (
                            <div
                              key={m}
                              className="flex items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-medium text-gray-700 dark:text-gray-200 min-w-0 truncate">{m}</span>
                                {form.splitMethod === 'ratio' && (
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min={0}
                                      value={form.ratios[m] ?? 50}
                                      onChange={e => changeRatio(m, Number(e.target.value) || 0)}
                                      className="w-14 border border-gray-200 dark:border-gray-700 rounded-lg px-1.5 py-1 text-sm text-left bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                    />
                                    <span className="text-xs text-gray-500 dark:text-gray-400">%</span>
                                  </div>
                                )}
                              </div>
                              <div className="w-24 flex-shrink-0 text-right">
                                {form.splitMethod === 'amount' ? (
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    value={form.splits[m] || ''}
                                    placeholder="0"
                                    onChange={e => changeSplitAmount(m, e.target.value)}
                                    className="w-24 border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5 text-sm text-right bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                  />
                                ) : (
                                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                                    {(form.splits[m] ?? 0).toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">合計</span>
                          <span className="text-sm font-bold text-gray-800 dark:text-gray-100">
                            ¥{splitTotal.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 dark:text-gray-500">メンバーがいません。{settingsLink}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 mt-6">
            {editingEntry && (
              <button
                onClick={remove}
                className="py-3 px-4 rounded-xl text-red-500 font-medium text-sm hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                削除
              </button>
            )}
            <div className="flex-1 flex gap-3">
              <button
                onClick={() => requestClose()}
                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-medium text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                キャンセル
              </button>
              <button
                onClick={save}
                disabled={!canSave}
                className="flex-1 py-3 rounded-xl font-medium text-sm transition-colors text-white bg-red-500 hover:bg-red-600 disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400"
              >
                {/* 金額が空でメモだけ入っているときは、事前入力として保存されることをボタンの文言で伝える */}
                {isPendingInput
                  ? (editingEntry ? '金額未入力で保存' : '金額未入力で追加')
                  : (editingEntry ? '保存' : '追加')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 編集内容を保存せずに閉じようとしたときの確認 */}
      {closeConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 px-8">
          <div className="bg-white dark:bg-gray-900 rounded-2xl w-full max-w-xs p-5 shadow-xl">
            <p className="text-base font-semibold text-gray-800 dark:text-gray-100 mb-1">変更を保存しますか？</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">保存しない場合、変更内容は破棄されます。</p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => {
                  const { after } = closeConfirm
                  setCloseConfirm(null)
                  if (save()) after?.()
                }}
                disabled={!canSave}
                className="w-full py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-medium text-sm transition-colors disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400"
              >
                保存する
              </button>
              <button
                onClick={() => {
                  const { after } = closeConfirm
                  setCloseConfirm(null)
                  onClose()
                  after?.()
                }}
                className="w-full py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-red-500 font-medium text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                保存しない
              </button>
              <button
                onClick={() => setCloseConfirm(null)}
                className="w-full py-2.5 rounded-xl text-gray-500 dark:text-gray-400 font-medium text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                編集に戻る
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
