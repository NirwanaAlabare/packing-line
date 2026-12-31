/** Pemanggil API backend Go. Token login otomatis ditambahkan ke header. */
import { API_URL, BASE_PATH } from './base'
import { setOnline } from './connection'

const TOKEN_KEY = 'pl_token'

/** Halaman /embed/... (ditanam di nds_wip): token dari alamat, tidak memakai / menimpa sesi login packing-line di browser ini. */
export const IS_EMBED = window.location.pathname.startsWith(BASE_PATH + '/embed/')
const embedToken = IS_EMBED ? new URLSearchParams(window.location.hash.slice(1)).get('token') : null

export const tokenStore = {
  get: () => (IS_EMBED ? embedToken : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  /** isi JSON balasan error (mis. index baris yang gagal) */
  data: unknown
  constructor(status: number, message: string, data: unknown = null) {
    super(message)
    this.status = status
    this.data = data
  }
}

/** Dipanggil saat server membalas 401 (token habis / tidak valid). */
let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const token = tokenStore.get()
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (e) {
    // dibatalkan sendiri (pindah halaman / request baru): bukan tanda server mati
    if (options.signal?.aborted) throw e
    setOnline(false)
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Pastikan backend sudah jalan.')
  }

  const data = await res.json().catch(() => null)
  // ada balasan JSON dari backend = terhubung (5xx tanpa JSON bisa dari proxy saat backend mati)
  if (data !== null || res.status < 500) setOnline(true)
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.()
    const msg = data?.message ?? (res.status >= 500 ? 'Server sedang bermasalah, coba lagi' : `Gagal (${res.status})`)
    throw new ApiError(res.status, msg, data)
  }
  return data as T
}
