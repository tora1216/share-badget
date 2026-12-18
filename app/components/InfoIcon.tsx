// お知らせ用のインフォアイコン(丸に i)。色は文字色(currentColor)に合わせる
export default function InfoIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" className={`flex-shrink-0 ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="M12 11v6" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="12" cy="7.5" r="1.5" fill="white" />
    </svg>
  )
}
