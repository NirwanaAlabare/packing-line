import type { CSSProperties } from 'react'
import { cn } from '../../lib/format'

/** Indikator memuat: lingkaran berputar + teks. */
export function Loading({ text = 'Memuat…', className, style }: { text?: string; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 p-5 text-xs text-mute', className)} style={style}>
      <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current" />
      {text}
    </div>
  )
}

/** Balok abu-abu berdenyut sebagai pengganti isi yang belum termuat. */
export const Skeleton = ({ className, style }: { className?: string; style?: CSSProperties }) => (
  <span className={cn('block animate-pulse rounded-md bg-black/8', className)} style={style} />
)

/** Memuat grid karton: lingkaran berputar + kotak-kotak karton berdenyut. */
export const CartonGridSkeleton = ({ n = 24, text = 'Memuat karton…', className }: { n?: number; text?: string; className?: string }) => (
  <div className={cn('col-span-full', className)}>
    <Loading text={text} className="pt-1 pb-3 text-pri" />
    <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-[7px] p-[3px]">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="flex h-[52px] animate-pulse flex-col items-center justify-center gap-1.5 rounded-[10px] border-[1.5px] border-[#e6e9ef] bg-[#fafbfc]">
          <span className="block h-3 w-7 rounded bg-black/8" />
          <span className="block h-2 w-9 rounded bg-black/6" />
        </span>
      ))}
    </div>
  </div>
)
