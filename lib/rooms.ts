export interface RoomMembership {
  groupId: string
  name: string
  passphrase: string
  inviteCode: string
  joinedAt: number
}

export interface UserRooms {
  rooms: RoomMembership[]
  mainRoomId: string
}

// 合言葉から SHA-256 ハッシュを計算し、そのままグループIDとして使う
// (平文の合言葉は groups/{groupId} 側にはどこにも保存・送信しない。
//   招待コードから groupId は引けるため、データの読み書きは別途「参加用の鍵」でメンバー登録した人に限る)
export async function hashPassphrase(passphrase: string): Promise<string> {
  return sha256Hex(passphrase.trim())
}

// ルームのメンバー登録に使う「参加用の鍵」。groupId とは別の文字列を足してハッシュするので、
// groupId(招待コードから誰でも引ける)を知っていても鍵は分からず、合言葉を知っている人だけが作れる。
// セキュリティルールは、この鍵が groups/{groupId}/secret/join に保存された値と一致する場合だけメンバー登録を許可する
export async function deriveJoinKey(passphrase: string): Promise<string> {
  return sha256Hex(`share-badget-join:${passphrase.trim()}`)
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

// 0/O, 1/I など見間違えやすい文字を除いた英数字で招待コードを生成する
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateInviteCode(length = 8): string {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)]
  }
  return code
}
