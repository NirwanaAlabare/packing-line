import { useState, type ReactNode } from 'react'
import { cn } from '../../lib/format'

/** Paging sederhana: { rows, bar }, default 20 baris per halaman. */
export function usePager<T>(xs: T[], size = 20) {
  const [page, setPage] = useState(0)
  const np = Math.max(1, Math.ceil(xs.length / size))
  const p = Math.min(page, np - 1)
  const nums = [...Array(np).keys()].filter((i) => np <= 7 || i === 0 || i === np - 1 || Math.abs(i - p) <= 1)
  const btn = 'h-[30px] min-w-[30px] rounded-lg border border-line bg-white px-2 text-xs font-semibold text-ink2 disabled:opacity-40'
  const items: ReactNode[] = []
  nums.forEach((i, k) => {
    if (k > 0 && i - nums[k - 1] > 1) items.push(<span key={'d' + i} className="px-0.5 text-xs text-mute">…</span>)
    items.push(
      <button key={i} type="button" className={cn(btn, i === p && 'border-pri bg-pri2 text-pri')} onClick={() => setPage(i)}>
        {i + 1}
      </button>,
    )
  })
  const bar = (
    <div className="ml-auto flex items-center gap-1">
      <span className="mr-1.5 text-[11.5px] text-mute">
        {xs.length ? p * size + 1 : 0}–{Math.min(xs.length, p * size + size)} dari {xs.length}
      </span>
      <button type="button" className={btn} disabled={!p} onClick={() => setPage(p - 1)}>
        ‹
      </button>
      {items}
      <button type="button" className={btn} disabled={p >= np - 1} onClick={() => setPage(p + 1)}>
        ›
      </button>
    </div>
  )
  return { rows: xs.slice(p * size, p * size + size), bar, reset: () => setPage(0) }
}
