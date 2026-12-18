'use client'

import type { BudgetSummary } from '../../lib/budget'

interface Props {
  summary: BudgetSummary | null
}

// 予算の残りをゲージで見せる。使った割合で色が変わり(緑 → 橙 → 赤)、使いすぎに気づけるようにする。
// 予算を1つも設定していなければ何も表示しない
export default function BudgetGauge({ summary }: Props) {
  if (!summary) return null

  const { budget, spent, remaining, usedRatio, dailyAllowance } = summary
  const over = remaining < 0
  const tone = over
    ? { bar: 'bg-red-500', text: 'text-red-500' }
    : usedRatio >= 0.8
      ? { bar: 'bg-orange-400', text: 'text-orange-500' }
      : { bar: 'bg-green-500', text: 'text-green-600 dark:text-green-400' }

  return (
    <div className="px-4 py-3 bg-white dark:bg-black border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">
          {over ? (
            <>予算を <span className={`text-lg font-bold ${tone.text}`}>{(-remaining).toLocaleString()}円</span> オーバー</>
          ) : (
            <>今月あと <span className={`text-lg font-bold ${tone.text}`}>{remaining.toLocaleString()}円</span></>
          )}
        </span>
        {/* 残りを残り日数で割った、これから1日に使っていい目安 */}
        {dailyAllowance !== null && (
          <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">
            1日あたり {dailyAllowance.toLocaleString()}円
          </span>
        )}
      </div>
      {/* ゲージ：使った分だけ伸びる。超過したら満タンの赤になる。右端に予算の総額を目盛りとして添える */}
      <div className="flex items-center gap-2">
        <div
          className="flex-1 h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden"
          title={`${spent.toLocaleString()}円 使用(${Math.round(usedRatio * 100)}%)`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out ${tone.bar}`}
            style={{ width: `${Math.min(usedRatio, 1) * 100}%` }}
          />
        </div>
        <span className="text-[11px] text-gray-400 dark:text-gray-500 flex-shrink-0">{budget.toLocaleString()}円</span>
      </div>
    </div>
  )
}
