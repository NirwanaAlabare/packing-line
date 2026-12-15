import { useEffect, useRef, useState } from 'react'
import { IS_TOUCH } from '../../lib/device'
import { cn } from '../../lib/format'
import { SearchIcon } from './icons'

export type SearchSelectOption = { value: string; label: string }

type Props = {
  value: string
  onChange: (v: string) => void
  options: SearchSelectOption[]
  placeholder?: string
  /** Teks kotak cari di dalam dropdown. */
  searchPlaceholder?: string
  className?: string
}

/** Lebar minimal dropdown (px). */
const PANEL_W = 280

/** Pengganti <select> dengan kotak cari di dalam dropdown. */
export default function SearchSelect({ value, onChange, options, placeholder = 'Pilih…', searchPlaceholder = 'Cari…', className }: Props) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  // dropdown rata kanan kalau di kiri tidak muat (tidak keluar layar / melebarkan halaman)
  const [right, setRight] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const current = options.find((o) => o.value === value)
  const qq = q.trim().toLowerCase()
  const list = qq ? options.filter((o) => o.label.toLowerCase().includes(qq)) : options

  // klik di luar -> tutup
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // baris yang disorot tetap terlihat saat pakai panah
  useEffect(() => {
    listRef.current?.children[hi]?.scrollIntoView({ block: 'nearest' })
  }, [hi])

  const toggle = () => {
    setQ('')
    setHi(Math.max(0, options.findIndex((o) => o.value === value)))
    const r = boxRef.current?.getBoundingClientRect()
    setRight(!!r && r.left + PANEL_W > window.innerWidth - 8)
    setOpen((o) => !o)
  }
  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
  }

  return (
    <div ref={boxRef} className={cn('relative', className)}>
      <button type="button" className="sel flex w-full items-center gap-2 text-left" onClick={toggle} title={current?.label}>
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-mute')}>{current?.label ?? placeholder}</span>
        <span className="text-[10px] text-mute">▾</span>
      </button>

      {open && (
        <div
          style={{ width: `max(100%, ${PANEL_W}px)` }}
          className={cn('absolute top-full z-20 mt-1 max-w-[calc(100vw-16px)] rounded-[10px]', right ? 'right-0' : 'left-0', 'border border-line bg-white p-1.5 shadow-card')}
        >
          <label className="mb-1 flex h-[30px] items-center gap-1.5 rounded-[8px] border border-line bg-soft px-2 text-mute focus-within:border-pri focus-within:bg-white">
            <SearchIcon />
            {/* tablet/HP: jangan fokus otomatis, supaya keyboard tidak langsung muncul (ketuk kotak cari kalau perlu) */}
            <input
              autoFocus={!IS_TOUCH}
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setHi(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setHi((h) => Math.min(h + 1, list.length - 1))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setHi((h) => Math.max(h - 1, 0))
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  if (list[hi]) pick(list[hi].value)
                } else if (e.key === 'Escape') {
                  // tutup dropdown saja, modal jangan ikut tertutup
                  e.stopPropagation()
                  setOpen(false)
                }
              }}
              placeholder={searchPlaceholder}
              autoComplete="off"
              className="w-full min-w-0 border-0 bg-transparent text-xs font-semibold text-ink outline-0"
            />
          </label>
          <ul ref={listRef} className="max-h-[240px] overflow-y-auto">
            {list.map((o, i) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => pick(o.value)}
                  onMouseEnter={() => setHi(i)}
                  className={cn(
                    // teks panjang turun ke baris berikutnya (tidak dipotong "…")
                    'w-full rounded-[7px] px-2 py-1.5 text-left text-[12.5px] leading-snug whitespace-normal [overflow-wrap:anywhere]',
                    i === hi && 'bg-soft',
                    o.value === value && 'font-bold text-pri',
                  )}
                >
                  {o.label}
                </button>
              </li>
            ))}
            {!list.length && <li className="px-2 py-2 text-center text-[12px] text-mute">Tidak ditemukan</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
