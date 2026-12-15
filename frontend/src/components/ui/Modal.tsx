import { useEffect, type ReactNode } from 'react'

type Props = {
  title: ReactNode
  subtitle?: ReactNode
  width?: number
  onClose: () => void
  children: ReactNode
}

/** Modal yang turun dari atas. Tutup dengan tombol ×, klik di luar, atau Esc. */
export default function Modal({ title, subtitle, width = 780, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      data-modal
      className="fixed inset-0 z-50 flex items-start justify-center bg-[rgba(30,37,52,.32)] p-2 backdrop-blur-[2px] sm:p-[18px] sm:pt-3"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="flex max-h-[calc(100%-4px)] w-full animate-drop flex-col rounded-2xl bg-white shadow-[0_20px_60px_rgba(20,30,50,.25)]"
        style={{ maxWidth: width }}
      >
        <div className="flex items-start gap-2.5 border-b border-line px-3 pt-3.5 pb-2.5 sm:px-4">
          <div>
            <b className="block text-[15px]">{title}</b>
            {subtitle && <small className="text-xs text-mute">{subtitle}</small>}
          </div>
          <button type="button" onClick={onClose} className="ml-auto h-8 w-8 shrink-0 rounded-[9px] bg-soft text-lg text-ink2">
            ×
          </button>
        </div>
        <div className="min-h-0 overflow-auto px-3 pt-3 pb-4 sm:px-4">{children}</div>
      </div>
    </div>
  )
}
