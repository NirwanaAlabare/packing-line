import { useEffect, useState, type ReactNode } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import { Loading, Skeleton } from '../../../components/ui/Loading'
import SearchInput from '../../../components/ui/SearchInput'
import { api } from '../../../lib/api'
import { dm, fmt, hm, pct, sum } from '../../../lib/format'
import { shipDaysOf, shipLabel } from '../../../lib/ship'
import { colorHex } from '../../../store/packingStore'
import { Scroll } from '../../leader/ui'
import { HPill, LineChip, StatusPill, type PoStatus } from '../ui'

type ApiPo = {
  po: string
  dest: string
  tgl_shipment: string | null
  order: number
  packed: number
  cartons: number
  full_cartons: number
  today: number
  items: { ws: string; color: string; style: string }[]
  last3: number
  lines: string[]
  wip: Record<string, number>
}

type Stat = ApiPo & { key: string; sisa: number; sisaC: number; sd: number | null; rate: number; pc: number; status: PoStatus; wipTot: number }

/** Warna line (berurutan), sama dengan tab WIP line. */
const PALETTE = ['#8391ee', '#6cc4ad', '#f0b762', '#ea8f9a', '#72b4e2', '#ab8fe2']

function stat(p: ApiPo): Stat {
  const sisa = Math.max(0, p.order - p.packed)
  return {
    ...p,
    key: `${p.po}\u0001${p.dest}`,
    sisa,
    sisaC: p.cartons - p.full_cartons,
    sd: p.tgl_shipment ? shipDaysOf(p.tgl_shipment) : null,
    rate: Math.round(p.last3 / 3),
    pc: pct(p.packed, p.order),
    status: sisa <= 0 ? 'done' : p.today ? 'run' : 'idle',
    wipTot: sum(Object.values(p.wip), (v) => v),
  }
}

const COLS: [string, (m: Stat) => boolean, string, string][] = [
  ['Minggu ini · ≤ H-3', (m) => m.sd != null && m.sd <= 3, '#c94a4a', '#fff4f4'],
  ['H-4 s/d H-7', (m) => m.sd != null && m.sd > 3 && m.sd <= 7, '#a86d14', '#fff8ec'],
  ['> H-7', (m) => m.sd == null || m.sd > 7, '#5b6be0', '#f4f6fe'],
]

/** Tab Ringkasan (data asli): KPI + papan PO aktif per jarak shipment. Klik kartu -> tab Karton PO itu. */
export default function SummaryTab({ onPick }: { onPick: (key: string) => void }) {
  const [q, setQ] = useState('')
  const [data, setData] = useState<{ rows: ApiPo[]; wip_total: number; at: number } | null>(null)
  const [error, setError] = useState('')

  // diperbarui 10 detik setelah request sebelumnya selesai (tidak menumpuk kalau server lambat)
  useEffect(() => {
    let live = true
    let id = 0
    // dibatalkan saat tab ditutup (juga request ganda StrictMode di mode dev)
    const ctl = new AbortController()
    const load = () =>
      api<{ rows: ApiPo[]; wip_total: number }>('/report/summary', { signal: ctl.signal })
        .then((res) => live && (setData({ ...res, at: Date.now() }), setError('')))
        .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil ringkasan'))
        .finally(() => {
          if (live) id = window.setTimeout(load, 10_000)
        })
    void load()
    return () => {
      live = false
      ctl.abort()
      window.clearTimeout(id)
    }
  }, [])

  const all = (data?.rows ?? []).map(stat).sort((a, b) => (a.sd ?? 9999) - (b.sd ?? 9999))
  const qq = q.trim().toLowerCase()
  const ms = all.filter((m) => !qq || [m.po, m.dest, ...m.items.flatMap((w) => [w.ws, w.style, w.color])].join(' ').toLowerCase().includes(qq))
  const act = all.filter((m) => m.status !== 'done')
  const near = act.find((m) => m.sd != null)
  const lineCol: Record<string, string> = {}
  ;[...new Set(all.flatMap((m) => [...Object.keys(m.wip), ...m.lines]))].sort().forEach((l, i) => (lineCol[l] = PALETTE[i % PALETTE.length]))

  const kpi: [string, string, ReactNode, string, string][] = [
    ['PO aktif', String(act.length), `${all.filter((m) => m.status === 'run').length} sedang dikerjakan hari ini`, '#eef0fd', '#5b6be0'],
    [
      'Shipment ≤ H-7',
      `${act.filter((m) => m.sd != null && m.sd <= 7).length} PO`,
      near?.tgl_shipment ? (
        <>
          terdekat {shipLabel(near.tgl_shipment)} <HPill n={near.sd!} />
        </>
      ) : (
        '-'
      ),
      '#fff3e0',
      '#a86d14',
    ],
    ['Saldo WIP', `${fmt(data?.wip_total ?? 0)} pcs`, 'siap dipacking di semua line', '#fde9e9', '#c94a4a'],
    ['Sisa packing', `${fmt(sum(act, (m) => m.sisa))} pcs`, `${fmt(sum(act, (m) => m.sisaC))} karton belum full`, '#f3effd', '#7a5fd0'],
    ['Output hari ini', `${fmt(sum(all, (m) => m.today))} pcs`, `rata² ${fmt(sum(all, (m) => m.rate))} pcs/hari (3 hr)`, '#e8f6f0', '#2f9e84'],
  ]

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        <b className="text-[13px]">Ringkasan produksi packing</b>
        {data && (
          <span className="text-[11.5px] text-mute">
            per {dm(data.at)} {hm(data.at)}
          </span>
        )}
        <SearchInput value={q} onChange={setQ} placeholder="Cari PO, WS, style, color…" className="ml-auto h-[34px] w-[340px] max-w-full" inputClassName="w-full" />
        {qq && (
          <span className="text-[11.5px] text-ink2">
            {ms.length} dari {all.length} PO
          </span>
        )}
      </div>
      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {kpi.map(([l, v, s, bg, c]) => (
          <div key={l} className="flex flex-col gap-0.5 rounded-xl px-3 py-2.5" style={{ background: bg }}>
            <small className="text-[11px] font-semibold text-ink2">{l}</small>
            {data ? (
              <>
                <b className="num text-[22px] leading-tight font-extrabold" style={{ color: c }}>
                  {v}
                </b>
                <span className="text-[11px] text-ink2">{s}</span>
              </>
            ) : (
              <>
                <Skeleton className="my-[3px] h-[22px] w-20" />
                <Skeleton className="h-3 w-32" />
              </>
            )}
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-3">
        {COLS.map(([t, fn, c, bg]) => {
          const xs = ms.filter(fn)
          return (
            <div key={t} className="flex min-h-[200px] flex-col rounded-xl p-2" style={{ background: bg }}>
              <div className="flex shrink-0 items-baseline justify-between px-1 pb-2" style={{ color: c }}>
                <b className="text-[13px]">{t}</b>
                <span className="text-[11px]">
                  {xs.length} PO · sisa {fmt(sum(xs, (m) => m.sisa))} pcs
                </span>
              </div>
              <Scroll className="flex flex-col gap-2">
                {xs.map((m) => (
                  <PoCard key={m.key} m={m} lineCol={lineCol} onClick={() => onPick(m.key)} />
                ))}
                {data && !xs.length && <div className="p-5 text-center text-xs text-mute">Tidak ada PO</div>}
                {!data && !error && (
                  <>
                    <Loading text="Memuat ringkasan…" className="pb-1" style={{ color: c }} />
                    {[0, 1].map((i) => (
                      <div key={i} className="flex shrink-0 flex-col gap-2 rounded-xl bg-white px-3 py-3">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-1/2" />
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-[52px] w-[52px] rounded-full!" />
                          <Skeleton className="h-8 flex-1" />
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </Scroll>
            </div>
          )
        })}
      </div>
    </>
  )
}

/** Kartu 1 PO di papan ringkasan. */
function PoCard({ m, lineCol, onClick }: { m: Stat; lineCol: Record<string, string>; onClick: () => void }) {
  const styles = [...new Set(m.items.map((w) => w.style).filter(Boolean))]
  const colors = [...new Set(m.items.map((w) => w.color))]
  const wip = Object.entries(m.wip)
    .filter(([, v]) => v > 0)
    .sort(([a], [b]) => a.localeCompare(b))
  const dot = m.status === 'done' ? 'var(--color-ok)' : 'var(--color-pri)'
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex shrink-0 flex-col gap-1.5 rounded-xl border-l-4 bg-white px-3 py-2.5 text-left shadow-[0_1px_4px_rgba(30,40,70,.08)] hover:bg-[#fafbfe]"
      style={{ borderLeftColor: colorHex(colors[0] ?? '') }}
    >
      <div className="flex items-center justify-between gap-2">
        <b className="text-[13.5px] [overflow-wrap:anywhere]">PO {m.po}</b>
        {m.sd != null && <HPill n={m.sd} done={m.status === 'done'} />}
      </div>
      <small className="-mt-1 text-[11px] text-mute">{[m.dest && `✈ ${m.dest}`, m.tgl_shipment && shipLabel(m.tgl_shipment)].filter(Boolean).join(' · ') || '-'}</small>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink2">
        <span className="font-semibold">{m.items.length > 1 ? `${m.items.length} WS` : `WS ${m.items[0]?.ws ?? '-'}`}</span>
        {styles.length > 0 && <span>{styles.join(', ')}</span>}
        <span className="flex flex-wrap items-center gap-1">
          {colors.map((c) => (
            <span key={c} className="flex items-center gap-1">
              <ColorDot color={colorHex(c)} size={7} /> {c}
            </span>
          ))}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${dot} ${m.pc * 3.6}deg, #e9ecf2 0)` }}>
          <span className="num grid h-[40px] w-[40px] place-items-center rounded-full bg-white text-[12px] font-extrabold">{m.pc}%</span>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-1 text-center">
          <Num v={fmt(m.sisa)} l="pcs lagi" />
          <Num v={fmt(m.sisaC)} l="karton lagi" />
          <Num v={m.today ? '+' + fmt(m.today) : '0'} l="hari ini" c={m.today ? 'var(--color-ok)' : 'var(--color-mute)'} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px]">
        <span className="text-[9.5px] font-bold tracking-[.06em] text-[#b3b9c6]">WIP</span>
        {wip.length ? (
          <>
            {wip.map(([l, v]) => (
              <LineChip key={l} u={l} color={lineCol[l]}>
                {' '}
                <b>{fmt(v)}</b>
              </LineChip>
            ))}
            <span className="text-ink2">
              = <b>{fmt(m.wipTot)}</b> pcs
            </span>
          </>
        ) : (
          <em className="text-mute">tidak ada WIP</em>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <StatusPill s={m.status} />
        {m.lines.length > 0 && <small className="text-mute">di</small>}
        {m.lines.map((l) => (
          <LineChip key={l} u={l} color={lineCol[l]} />
        ))}
      </div>
    </button>
  )
}

const Num = ({ v, l, c }: { v: string; l: string; c?: string }) => (
  <div className="flex flex-col">
    <b className="num text-[15px] leading-tight" style={c ? { color: c } : undefined}>
      {v}
    </b>
    <small className="text-[10px] text-mute">{l}</small>
  </div>
)
