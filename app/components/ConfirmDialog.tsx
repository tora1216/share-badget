'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string // 実行ボタンの文言(既定は「OK」)
  danger?: boolean // 削除など取り消せない操作は実行ボタンを赤にする
  alertOnly?: boolean // お知らせだけ(ボタンは「OK」の1つ)
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

// ブラウザ標準の confirm()/alert() の代わりに、アプリ内の確認画面を出す。
// `if (!(await confirm({ title: '削除しますか？', danger: true }))) return` のように使う
export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm は ConfirmProvider の内側で使ってください')
  return confirm
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const resolveRef = useRef<((ok: boolean) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>(next => {
    resolveRef.current?.(false) // 前の確認が開いたままなら「キャンセル」扱いで閉じる
    setOptions(next)
    return new Promise<boolean>(resolve => { resolveRef.current = resolve })
  }, [])

  const close = (ok: boolean) => {
    resolveRef.current?.(ok)
    resolveRef.current = null
    setOptions(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-8"
          onClick={e => { if (e.target === e.currentTarget) close(false) }}
        >
          <div className="bg-white dark:bg-gray-900 rounded-2xl w-full max-w-xs p-5 shadow-xl" role="alertdialog" aria-modal="true">
            <p className="text-base font-semibold text-gray-800 dark:text-gray-100">{options.title}</p>
            {options.message && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{options.message}</p>
            )}
            <div className="flex gap-2 mt-5">
              {!options.alertOnly && (
                <button
                  onClick={() => close(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-medium text-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  キャンセル
                </button>
              )}
              <button
                onClick={() => close(true)}
                autoFocus
                className={`flex-1 py-2.5 rounded-xl text-white font-medium text-sm transition-colors ${
                  options.danger ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-500 hover:bg-blue-600'
                }`}
              >
                {options.confirmLabel ?? 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
