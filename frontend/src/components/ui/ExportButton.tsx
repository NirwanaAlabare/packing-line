import { useEffect, useRef, useState } from 'react'
import { downloadFile } from '../../lib/download'

/**
 * Tombol Export Excel. File dibuat di server lalu diunduh dengan progres nyata:
 * - loading (data tabel belum termuat): "Memuat…"
 * - "Menyiapkan…" selama server membuat file
 * - "Mengunduh 45%" selama file diterima, selesai saat file utuh lalu disimpan
 */
export default function ExportButton({ loading, disabled, path, name }: { loading: boolean; disabled?: boolean; path: string; name: string }) {
  // undefined = diam, null = server menyiapkan, angka = progres unduh (NaN = ukuran tidak diketahui)
  const [prog, setProg] = useState<number | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const timer = useRef(0)
  const busy = prog !== undefined
  const wait = loading || busy

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const run = async () => {
    setErr('')
    window.clearTimeout(timer.current)
    try {
      await downloadFile(path, name, setProg)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal export')
      timer.current = window.setTimeout(() => setErr(''), 5000)
    } finally {
      setProg(undefined)
    }
  }

  const label = loading
    ? 'Memuat…'
    : prog === null
      ? 'Menyiapkan…'
      : prog !== undefined
        ? Number.isNaN(prog)
          ? 'Mengunduh…'
          : `Mengunduh ${Math.round(prog * 100)}%`
        : err
          ? 'Gagal, coba lagi'
          : 'Export Excel'

  return (
    <button
      type="button"
      className="btn btn-pri btn-sm h-[34px] gap-1 tabular-nums"
      disabled={wait || disabled}
      onClick={() => void run()}
      aria-busy={wait}
      title={err || undefined}
    >
      {wait ? (
        <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current/30 border-t-current" />
      ) : (
        <span className="shrink-0 leading-none">{err ? '⚠' : '⤓'}</span>
      )}
      <span>{label}</span>
    </button>
  )
}
