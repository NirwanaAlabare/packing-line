/** Potongan UI kecil yang dipakai di beberapa tab Leader. */
import type { ReactNode } from 'react'
import { Loading, Skeleton } from '../../components/ui/Loading'
import { cn, dm, hm } from '../../lib/format'

/** Tanggal + jam, contoh "10/12 09:15". */
export const DateTime = ({ t }: { t: number }) => (
  <span className="num whitespace-nowrap">
    <b>{dm(t)}</b> <span className="text-mute">{hm(t)}</span>
  </span>
)

/** Input qty dengan tombol − / + dan tombol "semua". */
export function Stepper({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.max(0, Math.min(max, v)))
  return (
    <span className="inline-flex items-center whitespace-nowrap">
      <span className="inline-flex items-center overflow-hidden rounded-[9px] border border-line bg-white">
        <button type="button" className="h-[30px] w-[30px] bg-soft text-base text-ink2" onClick={() => set(value - 1)}>
          −
        </button>
        <input
          className="num h-[30px] w-[46px] border-0 text-center font-bold outline-0"
          value={value}
          inputMode="numeric"
          onChange={(e) => set(parseInt(e.target.value) || 0)}
        />
        <button type="button" className="h-[30px] w-[30px] bg-soft text-base text-ink2" onClick={() => set(value + 1)}>
          +
        </button>
      </span>
      <button type="button" className="ml-1.5 text-[11px] font-semibold text-pri" onClick={() => set(max)}>
        semua
      </button>
    </span>
  )
}

/** Rentang tanggal Dari – s/d. */
export function DateRange({ from, to, min, max, onChange }: { from: string; to: string; min: string; max: string; onChange: (f: string, t: string) => void }) {
  const cls = 'inp h-[34px] w-[132px] px-2'
  return (
    <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-mute">
      <span>Dari</span>
      <input type="date" className={cls} value={from} min={min} max={to} onChange={(e) => onChange(e.target.value || min, to)} />
      <span>s/d</span>
      <input type="date" className={cls} value={to} min={from} max={max} onChange={(e) => onChange(from, e.target.value || max)} />
    </div>
  )
}

/** Bagian bawah tab: info di kiri, tombol / paging di kanan.
 * Layar sempit: tombol / paging turun ke baris bawah (tidak terpotong).
 * hint: info hanya teks petunjuk -> disembunyikan di layar sempit (< lg). */
export const Foot = ({ info, hint = false, children }: { info: ReactNode; hint?: boolean; children?: ReactNode }) => (
  <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-2 border-t border-line pt-2.5">
    <div className={cn('min-w-0 flex-[1_1_260px] text-xs text-ink2', hint && 'max-lg:hidden')}>{info}</div>
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">{children}</div>
  </div>
)

/** Area tabel yang bisa di-scroll.
 * fit: hanya tabel yang di-scroll (isi tab tidak ikut scroll), tanpa tinggi minimal. */
export const Scroll = ({ children, className, fit = false }: { children: ReactNode; className?: string; fit?: boolean }) => (
  <div className={cn('min-h-0 flex-1 overflow-auto [scrollbar-width:thin]', !fit && 'md:min-h-[260px]', className)}>{children}</div>
)

/** Lebar balok skeleton per kolom (bergantian supaya terlihat seperti isi tabel). */
const SKW = ['w-16', 'w-24', 'w-20', 'w-28', 'w-12', 'w-20', 'w-10', 'w-16', 'w-14']

/** Tabel saat data masih dimuat: lingkaran berputar + beberapa baris berdenyut. */
export const LoadingRow = ({ colSpan, text, rows = 5 }: { colSpan: number; text?: string; rows?: number }) => (
  <>
    <tr>
      <td colSpan={colSpan} className="p-1.5">
        <Loading text={text} className="p-2 text-pri" />
      </td>
    </tr>
    {Array.from({ length: rows }, (_, r) => (
      <tr key={r}>
        {Array.from({ length: colSpan }, (_, c) => (
          <td key={c}>
            <Skeleton className={cn('h-3.5', SKW[(c + r) % SKW.length])} />
            {c === 0 && <Skeleton className="mt-1.5 h-2.5 w-10" />}
          </td>
        ))}
      </tr>
    ))}
  </>
)

export const Empty =({ children, colSpan }: { children: ReactNode; colSpan: number }) => (
  <tr>
    <td colSpan={colSpan} className="p-[30px] text-center text-mute">
      {children}
    </td>
  </tr>
)
