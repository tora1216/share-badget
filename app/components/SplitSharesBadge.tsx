import type { Entry } from '../types'
import { getOrderedSplitShares } from '../../lib/warikan'

// 均等でない割り勘の負担額ラベル(自分の分が左)。例：(63,000 / 105,000)
export default function SplitSharesBadge({ entry, myDisplayName, className = '' }: {
  entry: Entry
  myDisplayName: string
  className?: string
}) {
  const shares = getOrderedSplitShares(entry, myDisplayName)
  return (
    <span className={`inline-flex items-center text-xs text-gray-600 dark:text-white whitespace-nowrap ${className}`}>
      (
      {shares.map((share, i) => (
        <span key={i} className="inline-flex items-center">
          {i > 0 && <span className="mx-1.5 opacity-50">/</span>}
          {share.toLocaleString()}
        </span>
      ))}
      )
    </span>
  )
}
