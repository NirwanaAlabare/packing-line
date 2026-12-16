import { useSyncExternalStore } from 'react'

/**
 * State panduan (modal + tur sorot) yang dipakai bersama oleh tombol Panduan di header,
 * GuideHost di layout, dan halaman (tur otomatis pertama kali).
 * - open    : modal panduan tampil
 * - section : bagian modal yang dituju saat dibuka
 * - step    : langkah tur yang sedang disorot (-1 = tidak ada tur)
 */
export type GuideState = { open: boolean; section: string | null; step: number; first: boolean }

let state: GuideState = { open: false, section: null, step: -1, first: false }
const subs = new Set<() => void>()

function set(next: Partial<GuideState>) {
  state = { ...state, ...next }
  subs.forEach((f) => f())
}

export const useGuideState = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )

export const openGuide = (section: string | null = null) => set({ open: true, section, step: -1 })
export const closeGuide = () => set({ open: false, section: null })
export const startTour = (step = 0, first = false) => set({ open: false, section: null, step, first })
export const setStep = (step: number) => set({ step })
/** Tutup tur, lalu buka lagi panduan di bagian `section` (kosong = paling atas). */
export const endTour = (section: string | null) => set({ step: -1, first: false, open: true, section })

/** Tanda tur sudah pernah dilihat, per user per browser. */
const seenKey = (page: string, username: string) => `pl_tour_seen_${page}_${username}`
export const tourSeen = (page: string, username: string) => {
  try {
    return localStorage.getItem(seenKey(page, username)) === '1'
  } catch {
    return true
  }
}
export const markTourSeen = (page: string, username: string) => {
  try {
    localStorage.setItem(seenKey(page, username), '1')
  } catch {
    /* localStorage tidak tersedia: abaikan */
  }
}
