/** Pemanggil API backend Go. Token login otomatis ditambahkan ke header. */
import { setOnline } from './connection'

const TOKEN_KEY = 'pl_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Dipanggil saat server membalas 401 (token habis / tidak valid). */
let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = tokenStore.get()
  let res: Response
  try {
    res = await fetch('/api' + path, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    setOnline(false)
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Pastikan backend sudah jalan.')
  }

  const data = await res.json().catch(() => null)
  // ada balasan JSON dari backend = terhubung (5xx tanpa JSON bisa dari proxy saat backend mati)
  if (data !== null || res.status < 500) setOnline(true)
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.()
    const msg = data?.message ?? (res.status >= 500 ? 'Server sedang bermasalah, coba lagi' : `Gagal (${res.status})`)
    throw new ApiError(res.status, msg)
  }
  return data as T
}
