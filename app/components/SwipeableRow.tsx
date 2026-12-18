'use client'

import { useRef, useState } from 'react'

const ACTION_WIDTH = 72 // 左スワイプで出てくるボタンの幅(px)

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  actionLabel: React.ReactNode
  onAction: () => void
  children: React.ReactNode
}

// 左にスワイプすると右端からボタンが出てくる行。
// 縦スクロールはブラウザに任せ(touch-action: pan-y)、横の動きだけを拾う
export default function SwipeableRow({ open, onOpenChange, actionLabel, onAction, children }: Props) {
  const startRef = useRef<{ x: number; y: number; base: number } | null>(null)
  const horizontalRef = useRef<boolean | null>(null) // この操作が横スワイプかどうか(最初の動きで判定)
  const [dragOffset, setDragOffset] = useState<number | null>(null)

  const offset = dragOffset ?? (open ? -ACTION_WIDTH : 0)

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    startRef.current = { x: t.clientX, y: t.clientY, base: open ? -ACTION_WIDTH : 0 }
    horizontalRef.current = null
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = startRef.current
    if (!start) return
    const t = e.touches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (horizontalRef.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      horizontalRef.current = Math.abs(dx) > Math.abs(dy)
    }
    if (!horizontalRef.current) return
    setDragOffset(Math.min(0, Math.max(-ACTION_WIDTH, start.base + dx)))
  }

  const handleTouchEnd = () => {
    if (horizontalRef.current && dragOffset !== null) {
      onOpenChange(dragOffset < -ACTION_WIDTH / 2)
    }
    startRef.current = null
    horizontalRef.current = null
    setDragOffset(null)
  }

  return (
    <div className="relative overflow-hidden">
      <button
        type="button"
        onClick={() => { onOpenChange(false); onAction() }}
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-blue-500 active:bg-blue-600 text-white text-xs font-semibold leading-tight text-center px-2"
        style={{ width: ACTION_WIDTH }}
        tabIndex={open ? 0 : -1}
      >
        {actionLabel}
      </button>
      <div
        className={`relative bg-white dark:bg-black touch-pan-y ${dragOffset === null ? 'transition-transform duration-200' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        // 開いている間に行をタップしたら、編集を開かずに閉じるだけにする
        onClickCapture={e => {
          if (open) {
            e.stopPropagation()
            e.preventDefault()
            onOpenChange(false)
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}
