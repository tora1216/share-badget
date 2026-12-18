// 支払った人のラベル色。ルーム参加メンバーの並び順(参加順)で決める:1人目=緑系、2人目=青系、以降は順番に割り当て
// Tailwindはクラス名を静的に検出するため、色ごとにクラス文字列を丸ごと書いておく
const MEMBER_BADGE_CLASSES = [
  'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400',
  'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400',
  'bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400',
  'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400',
  'bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-400',
  'bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400',
]

// ルームを抜けたなど、現在のメンバーに居ない人はグレーで表示する
const UNKNOWN_MEMBER_BADGE_CLASS = 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'

export function getMemberBadgeClass(name: string, members: string[]): string {
  const index = members.indexOf(name)
  if (index < 0) return UNKNOWN_MEMBER_BADGE_CLASS
  return MEMBER_BADGE_CLASSES[index % MEMBER_BADGE_CLASSES.length]
}
