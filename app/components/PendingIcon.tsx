// 金額未入力(事前入力)を示す赤いインフォアイコン
export default function PendingIcon({ size = 14 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" className="flex-shrink-0" aria-label="金額未入力">
      <circle cx="12" cy="12" r="11" fill="#ef4444" />
      <path d="M12 11v6" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="12" cy="7.5" r="1.5" fill="white" />
    </svg>
  )
}
