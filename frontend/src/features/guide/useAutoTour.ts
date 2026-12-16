import { useEffect } from 'react'
import { startTour, tourSeen } from './guideStore'

/** Tur otomatis saat halaman pertama kali dibuka user ini (per user per browser). */
export function useAutoTour(page: string, username: string) {
  useEffect(() => {
    if (tourSeen(page, username)) return
    // beri jeda supaya layout & data selesai tampil dulu
    const t = setTimeout(() => {
      if (!document.querySelector('[data-modal]')) startTour(0, true)
    }, 700)
    return () => clearTimeout(t)
  }, [page, username])
}
