import { useEffect, useSyncExternalStore } from 'react'
import { API_URL } from './base'

/** Status koneksi ke backend: true = terhubung. Diperbarui oleh setiap panggilan API dan ping berkala. */
let online = true
const subs = new Set<() => void>()

export const setOnline = (v: boolean) => {
  if (v === online) return
  online = v
  subs.forEach((f) => f())
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => subs.delete(f)
}

/** Cek backend lewat /api/ping (tanpa login). */
const ping = () =>
  fetch(API_URL + '/ping', { cache: 'no-store' })
    .then((r) => setOnline(r.ok))
    .catch(() => setOnline(false))

/** Status koneksi untuk komponen; selama dipakai, backend di-ping tiap 10 detik. */
export function useOnline() {
  useEffect(() => {
    void ping()
    const id = window.setInterval(ping, 10_000)
    const off = () => setOnline(false)
    window.addEventListener('online', ping)
    window.addEventListener('offline', off)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('online', ping)
      window.removeEventListener('offline', off)
    }
  }, [])
  return useSyncExternalStore(subscribe, () => online)
}
