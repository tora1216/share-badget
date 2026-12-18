'use client'

import { useEffect } from 'react'

export interface SaveToastContent {
  emoji: string
  title: string
  sub?: string
}

const DURATION_MS = 1800

// 支出を保存したときに画面下に少しだけ出る通知。絵文字が弾むように出て、自動で消える
export default function SaveToast({ content, onDone }: { content: SaveToastContent; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, DURATION_MS)
    return () => clearTimeout(timer)
  }, [onDone])

  return (
    <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 pointer-events-none">
      <div
        className="save-toast flex items-center gap-3 bg-white/95 dark:bg-gray-800/95 backdrop-blur border border-gray-100 dark:border-gray-700 shadow-lg rounded-2xl pl-3 pr-5 py-2.5"
        role="status"
      >
        <span className="save-toast-emoji text-2xl leading-none">{content.emoji}</span>
        <span className="flex flex-col">
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">{content.title}</span>
          {content.sub && <span className="text-xs text-gray-500 dark:text-gray-400">{content.sub}</span>}
        </span>
      </div>
    </div>
  )
}
