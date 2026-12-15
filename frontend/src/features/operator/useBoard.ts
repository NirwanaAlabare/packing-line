import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { applyBoard, type BoardInput, type BoardPo } from '../../store/packingStore'
import { notifyChange } from '../../store/version'

const REFRESH_MS = 10_000

/**
 * Ambil data layar operator dari backend (PO, saldo WIP, karton)
 * lalu masukkan ke store. Diperbarui otomatis tiap 10 detik.
 */
export function useBoard(line: string, username: string) {
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api<{ pos: BoardPo[]; inputs: BoardInput[] }>('/operator/board')
      applyBoard(line, username, res.pos, res.inputs ?? [])
      setError('')
      setLoaded(true)
      notifyChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengambil data')
    }
  }, [line, username])

  useEffect(() => {
    // muat pertama kali, lalu refresh berkala
    const first = window.setTimeout(load, 0)
    const id = window.setInterval(load, REFRESH_MS)
    // layar kembali aktif (tablet bangun / pindah tab) -> langsung ambil ulang
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  return { loaded, error, reload: load }
}
