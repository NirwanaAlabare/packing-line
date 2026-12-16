import type { CSSProperties } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import ProgressBar from '../../../components/ui/ProgressBar'
import { cn, fmt, pct } from '../../../lib/format'
import { csum, ctot, cws, lastCartonNo, sal, WSM } from '../../../store/packingStore'
import { openCartons } from '../selectors'
import type { OperatorState } from '../useOperator'

const navBtn = 'grid h-[34px] w-[34px] place-items-center rounded-[10px] border border-line bg-white text-base text-ink2 disabled:opacity-35'

/** Kartu karton aktif: navigasi karton + matriks color × size (isi lewat scan barcode). */
export default function ActiveCarton({ op }: { op: OperatorState }) {
  const { p, ci, line, flash } = op
  const c = ci != null ? p.c[ci] : null

  if (!c) {
    return (
      <div data-guide="active" className="card shrink-0 px-3 py-2.5">
        <div className="p-2 text-center text-mute">{p.c.length ? 'Semua karton PO ini sudah full 🎉' : 'Belum ada packing list untuk PO ini'}</div>
      </div>
    )
  }

  const open = openCartons(p)
  const k = open.indexOf(ci!)
  const tot = csum(c)
  const T = ctot(c)
  const by = Object.entries(c.by).filter(([, v]) => v > 0)
  const rows = cws(c)
  const cols = p.sz.filter((s) => c.slots.some((x) => x.s === s))

  return (
    <div data-guide="active" className="card flex shrink-0 flex-col gap-[9px] px-3 py-2.5">
      {c.del && (
        <div className="rounded-[10px] border border-dashed border-[#efb3ba] bg-[#fff4f5] px-3 py-1.5 text-[12px] font-medium text-[#b84652]">
          Karton #{c.n} ini sudah dihapus dari packing list. Isinya tetap ditampilkan, tapi tidak bisa diisi lagi.
        </div>
      )}
      {/* navigasi karton + progress */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" className={navBtn} onClick={() => op.nav(open, -1)} disabled={k <= 0}>
          ‹
        </button>
        <div className="min-w-[72px] px-1.5 py-0.5 text-center">
          <small className="block text-[10px] font-semibold tracking-[.04em] text-mute uppercase">Karton aktif</small>
          <b className="num text-[22px] leading-none font-extrabold">
            #{c.n}
            <span className="text-[11px] font-semibold text-mute"> / {lastCartonNo(p)}</span>
          </b>
        </div>
        <button type="button" className={navBtn} onClick={() => op.nav(open, 1)} disabled={k >= open.length - 1}>
          ›
        </button>

        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1 sm:pl-1.5">
          <div className="mb-[5px] flex justify-between text-xs text-ink2">
            <span>
              <span className="pill pill-pri text-[10.5px]">{c.type}</span>
              <span className="hidden sm:inline"> &nbsp;scan barcode untuk +1</span>
            </span>
            <span>
              <b className="num text-[15px] text-ink">{tot}</b> / {T} pcs
            </span>
          </div>
          <ProgressBar value={pct(tot, T)} color="var(--c)" />
          <div className="mt-[5px] truncate text-[11px] text-mute">
            Diisi oleh:{' '}
            {by.length
              ? by.map(([l, v], idx) => (
                  <span key={l}>
                    {idx > 0 && ' · '}
                    {l === line ? <b>{l}</b> : l} ({v})
                  </span>
                ))
              : 'belum ada'}
          </div>
        </div>
      </div>

      {/* matriks color × size — di layar sempit bisa digeser ke samping */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
      <div
        className={cn('grid gap-[5px] [--lw:104px]', cols.length > 8 ? 'sm:[--lw:150px]' : 'sm:[--lw:170px]')}
        style={{
          gridTemplateColumns: `var(--lw) repeat(${cols.length},minmax(52px,1fr))`,
          minWidth: `calc(var(--lw) + ${cols.length * 57}px)`,
          gridTemplateRows: `16px repeat(${rows.length},1fr)`,
          height: rows.length > 1 ? 16 + rows.length * 76 + rows.length * 5 : 120,
        }}
      >
        <span />
        {cols.map((s) => (
          <span key={s} className="self-end text-center text-[11.5px] font-bold text-ink2">
            {s}
          </span>
        ))}
        {rows.map((w) => {
          const x = WSM[w]
          // mode "Hanya WS lain": baris ini tidak ikut terisi saat scan -> diredupkan
          const off = op.mode !== 'set' && op.modeWs.includes(w) && op.mode !== w
          return [
            <div key={w} className={cn('flex min-w-0 flex-col justify-center rounded-[10px] bg-soft px-[9px]', off && 'opacity-40')}>
              <b className="flex items-center gap-1.5 overflow-hidden text-[12.5px] whitespace-nowrap">
                <ColorDot color={x.hex} size={10} />
                {x.color}
              </b>
              <small className="block text-[10px] leading-tight text-ink2">
                <b>WS {x.ws}</b> · {x.sc}
              </small>
              <small className="hidden text-[10px] leading-tight text-mute sm:block">{x.style}</small>
            </div>,
            ...cols.map((s) => {
              const si = c.slots.findIndex((y) => y.w === w && y.s === s)
              if (si < 0) return <span key={w + s} className="rounded-[10px] border-[1.5px] border-dashed border-[#eceef3]" />
              const y = c.slots[si]
              const wip = sal(line, w, s)
              const full = y.f >= y.t
              const fl = flash && flash.sis.includes(si) ? flash : null
              return (
                <div
                  // key berubah saat di-flash supaya animasinya diputar ulang
                  key={w + s + (fl ? '-' + fl.n : '')}
                  style={{ '--cb': x.hex + '1f', '--cf': x.hex } as CSSProperties}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-[10px] border-[1.5px] border-transparent p-0.5',
                    full ? 'bg-[#e8f6f0]' : 'bg-(--cb)',
                    off ? 'opacity-30' : !full && wip <= 0 && 'opacity-50',
                    fl?.kind === 'flash' && 'animate-flash',
                    fl?.kind === 'shake' && 'animate-shake',
                  )}
                >
                  {full && <span className="absolute top-[3px] right-1.5 text-[11px] font-extrabold text-ok">✓</span>}
                  <span className="num text-[17px] leading-none font-extrabold">
                    {y.f}
                    <small className="text-[10.5px] font-semibold text-ink2">/{y.t}</small>
                  </span>
                  <ProgressBar value={pct(y.f, y.t)} color={full ? '#4fb699' : 'var(--cf)'} height={5} trackColor="rgba(255,255,255,.95)" className="w-[72%]" />
                  <span className="text-[9.5px] text-ink2">
                    WIP <b className="num">{fmt(wip)}</b>
                  </span>
                  {y.barcode && (
                    <span className="num max-w-[calc(100%-6px)] truncate rounded-md bg-white/90 px-1.5 py-[2px] text-[11px] leading-none font-semibold tracking-[.02em] text-ink2" title={'Barcode ' + y.barcode}>
                      {y.barcode}
                    </span>
                  )}
                </div>
              )
            }),
          ]
        })}
      </div>
      </div>
    </div>
  )
}
