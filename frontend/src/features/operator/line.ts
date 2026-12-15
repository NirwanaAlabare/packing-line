import type { AuthUser } from '../auth/types'

/**
 * Cari nomor line di sebuah teks (nama / username).
 * Contoh "LINE 01" / "line_01" / "Line-1" -> "LINE 01" (LINE + 2 digit). Null kalau tidak ada.
 */
export function lineFromText(text: string | null | undefined): string | null {
  const m = text?.match(/line[\s_-]*0*(\d+)/i)
  return m ? `LINE ${m[1].padStart(2, '0')}` : null
}

/** Line operator dari akun login: dicari di nama lalu username. */
export function lineOfUser(user: Pick<AuthUser, 'name' | 'username'>): string | null {
  return lineFromText(user.name) ?? lineFromText(user.username)
}
