import { useEffect, useState } from 'react'

/**
 * Perangkat sentuh? maxTouchPoints juga menangkap iPad yang memakai trackpad
 * (di sana `pointer: coarse` bisa bernilai false).
 */
const TOUCH = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches)

/** Arah layar fisik (tidak terpengaruh keyboard, beda dengan lebar/tinggi viewport). */
const orientation = () => screen.orientation?.type ?? ''

/**
 * Tinggi layar (px) yang TIDAK ikut menyusut saat keyboard layar muncul.
 * Di tablet, membuka keyboard mengecilkan viewport -> layout 1 layar jadi gepeng.
 *
 * Aturan:
 * - tinggi boleh BERTAMBAH kapan saja (keyboard ditutup, toolbar browser hilang);
 * - di layar sentuh, tinggi hanya boleh BERKURANG kalau tablet diputar atau keluar layar penuh;
 * - di komputer (mouse) selalu mengikuti ukuran jendela.
 */
export function useStableHeight() {
  const [h, setH] = useState(() => window.innerHeight)

  useEffect(() => {
    let orient = orientation()
    const update = () => {
      const nh = window.innerHeight
      const rotated = orientation() !== orient
      orient = orientation()
      setH((cur) => (nh > cur || rotated || !TOUCH ? nh : cur))
    }
    // setelah halaman dibuka / diputar, ukur ulang sebentar lagi (animasi browser)
    const later = () => setTimeout(update, 350)
    // keluar/masuk layar penuh: ukur ulang paksa (tinggi boleh berkurang)
    const onFs = () => setTimeout(() => setH(window.innerHeight), 350)
    const timers = [300, 900, 2000].map((ms) => setTimeout(update, ms))
    // Saat layar disentuh (sebelum keyboard naik) tinggi masih penuh -> ukur di sini.
    // Ini menangani halaman yang dibuka saat keyboard login masih turun.
    const opts = { capture: true, passive: true }
    const vv = window.visualViewport
    window.addEventListener('resize', update)
    vv?.addEventListener('resize', update)
    window.addEventListener('orientationchange', later)
    screen.orientation?.addEventListener('change', later)
    document.addEventListener('pointerdown', update, opts)
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      timers.forEach(clearTimeout)
      window.removeEventListener('resize', update)
      vv?.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', later)
      screen.orientation?.removeEventListener('change', later)
      document.removeEventListener('pointerdown', update, opts)
      document.removeEventListener('fullscreenchange', onFs)
    }
  }, [])

  return h
}
