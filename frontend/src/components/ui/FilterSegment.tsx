import type { CSSProperties } from 'react'
import { cn } from '../../lib/format'

export type FilterOption<K extends string> = { key: K; label: string; count?: number }

type Props<K extends string> = {
  options: FilterOption<K>[]
  value: K | null
  onChange: (k: K) => void
  /** Warna aktif (border) dan latar aktif. Default warna utama. */
  color?: string
  softColor?: string
}

/** Tombol filter berjejer, contoh: Belum full / Full / Semua. */
export default function FilterSegment<K extends string>({ options, value, onChange, color, softColor }: Props<K>) {
  const style = { '--c': color ?? 'var(--color-pri)', '--cs': softColor ?? 'var(--color-pri2)' } as CSSProperties
  return (
    <div className="flex shrink-0 gap-1" style={style}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={cn(
            'flex items-center gap-[5px] rounded-[9px] border px-2.5 py-[5px] text-[11.5px] font-semibold',
            value === o.key ? 'border-(--c) bg-(--cs) text-ink' : 'border-line bg-soft text-ink2',
          )}
        >
          {o.label}
          {o.count != null && <span className="num rounded-[7px] bg-white px-[5px] text-[10.5px]">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}
