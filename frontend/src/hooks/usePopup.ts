import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export type PopupKind = 'ok' | 'bad' | 'done'

export type PopupData = {
  kind: PopupKind
  title: ReactNode
  sub: ReactNode
  qty?: ReactNode
  qtySub?: ReactNode
}

/** Menampilkan popup notifikasi dari atas (hasil scan dll), hilang otomatis. */
export function usePopup() {
  const [data, setData] = useState<PopupData | null>(null)
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback((d: PopupData, ms?: number) => {
    setData(d)
    setOpen(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(false), ms ?? (d.kind === 'bad' ? 3500 : 2200))
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { data, open, show }
}
