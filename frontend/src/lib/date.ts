/** Helper tanggal (input type=date memakai format YYYY-MM-DD, waktu lokal). */
import { useEffect, useState } from 'react'

export const DAY_MS = 86_400_000

const pad2 = (n: number) => String(n).padStart(2, '0')

/** ms -> "YYYY-MM-DD". */
export const ymd = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** "YYYY-MM-DD" -> ms jam 00:00 lokal. */
export const fromYmd = (s: string) => new Date(s + 'T00:00').getTime()

/** Jam 00:00 hari ini (ms). */
export const startOfToday = () => new Date().setHours(0, 0, 0, 0)

/** Jam 00:00 hari ini, otomatis berganti saat lewat tengah malam (tanpa refresh halaman). */
export function useToday() {
  const [today, setToday] = useState(startOfToday)
  useEffect(() => {
    const id = window.setTimeout(() => setToday(startOfToday()), Math.max(1000, today + DAY_MS - Date.now() + 1000))
    return () => window.clearTimeout(id)
  }, [today])
  return today
}
