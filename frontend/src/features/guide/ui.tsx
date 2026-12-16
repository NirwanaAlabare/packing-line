import { useContext, type CSSProperties, type ReactNode } from 'react'
import { GuideCtx } from './context'
import { cn } from '../../lib/format'

/** Kotak di peta halaman: klik kotak = sorot di halaman, klik nomor = lompat ke penjelasan. */
export function Zone({
  n,
  spot,
  sec,
  title,
  desc,
  tipRight,
  className,
  style,
  children,
}: {
  n: number
  spot: string
  sec: string
  title: string
  desc: string
  tipRight?: boolean
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  const g = useContext(GuideCtx)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => g.spot(spot)}
      onKeyDown={(e) => e.key === 'Enter' && g.spot(spot)}
      className={cn('relative cursor-pointer rounded-md transition-shadow hover:z-[6] hover:shadow-[0_0_0_2px_var(--color-pri)]', className)}
      style={style}
    >
      <button
        type="button"
        aria-label={title}
        onClick={(e) => {
          e.stopPropagation()
          g.goSection(sec)
        }}
        className="group absolute -top-2 -left-2 z-[2] grid h-5 w-5 place-items-center rounded-full bg-pri text-[10.5px] font-bold text-white shadow-[0_0_0_2px_#fff] hover:z-[7] hover:bg-ink focus-visible:z-[7]"
      >
        {n}
        <span
          role="tooltip"
          className={cn(
            'pointer-events-none invisible absolute top-[calc(100%+7px)] w-[220px] rounded-lg bg-ink px-2.5 py-2 text-left text-[11.5px] leading-snug font-normal text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100',
            tipRight ? 'right-[-4px]' : 'left-[-4px]',
          )}
        >
          <b className="mb-0.5 block text-[12px] text-pri3">{title}</b>
          {desc}
          <small className="mt-1 block text-[10px] text-white/60">Klik nomor untuk penjelasan · klik kotak untuk lihat di halaman</small>
        </span>
      </button>
      {children}
    </div>
  )
}

/** Alur singkat: kotak-kotak berpanah. Kotak terakhir berwarna hijau. */
export function Flow({ items }: { items: [string, string][] }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-stretch gap-2">
      {items.map(([b, s], i) => (
        <div key={b} className="contents">
          {i > 0 && <i className="hidden self-center font-bold text-pri not-italic sm:block">→</i>}
          <div className={cn('min-w-[130px] flex-1 rounded-[10px] border px-3 py-2', i === items.length - 1 ? 'border-[#c6e7da] bg-ok2' : 'border-line bg-soft')}>
            <b className="block text-[12.5px] text-pri">{b}</b>
            <span className="text-[11.5px] text-mute">{s}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Tabel 2 kolom: istilah | penjelasan. */
export function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <table className="w-full border-collapse text-[12.5px]">
      <tbody>
        {rows.map(([k, v], i) => (
          <tr key={i} className="border-b border-[#f1f3f7] last:border-0">
            <td className="w-[190px] py-1.5 pr-3 align-top font-semibold text-pri max-sm:w-[120px]">{k}</td>
            <td className="py-1.5 align-top leading-relaxed">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Titik warna kecil sebagai legenda. */
export const Dot = ({ c, dashed }: { c: string; dashed?: boolean }) => (
  <span className={cn('mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] border align-[-1px]', dashed && 'border-dashed')} style={{ background: c, borderColor: dashed ? '#d65f69' : c }} />
)

/** Daftar poin. */
export const List = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1 pl-[18px] leading-relaxed">{children}</ul>
