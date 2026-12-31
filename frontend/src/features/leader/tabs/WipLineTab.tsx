import { useEffect, useState, type CSSProperties } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import Modal from '../../../components/ui/Modal'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { cn, dm, fmt, sum } from '../../../lib/format'
import { colorHex, sortSizes } from '../../../store/packingStore'
import { LINE_COLORS, lineColor, lineName, matchText, type Item } from '../apiTypes'
import ExportButton from '../../../components/ui/ExportButton'
import { DAY_MS, fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { Scroll } from '../ui'
import { Loading, Skeleton } from '../../../components/ui/Loading'

const MUT = ['rcv', 'inp', 'undo', 'tin', 'tout', 'sin', 'sout'] as const
const WK = ['awal', ...MUT, 'akhir'] as const
type WipKey = (typeof WK)[number]
type Tot = Record<WipKey, number>
type ApiRow = Item & { line: string; ppic_master_so_id: number; so_det_id: number } & Record<'awal' | (typeof MUT)[number], number>
type Row = ApiRow & { akhir: number }

const tot = (xs: Row[]) => Object.fromEntries(WK.map((k) => [k, sum(xs, (r) => r[k])])) as Tot
const wIn = (t: Tot) => t.rcv + t.undo + t.tin + t.sin
const wOut = (t: Tot) => t.inp + t.tout + t.sout
const wsKey = (r: Item) => `${r.ws}~${r.color}`

/** Ringkas saldo: awal, ▲ masuk, ▼ keluar. */
const Chips = ({ t }: { t: Tot }) => (
  <div className="flex flex-wrap gap-1">
    <span className="rounded-md bg-[#dfeefa] px-[7px] py-0.5 text-[11px] font-bold whitespace-nowrap text-[#1b5f97]" title="Saldo awal">
      {fmt(t.awal)}
    </span>
    <span className="rounded-md bg-[#ddf3e8] px-[7px] py-0.5 text-[11px] font-bold whitespace-nowrap text-[#2f8f63]" title="Masuk: WIP masuk + undo + transfer/switch masuk">
      ▲ {fmt(wIn(t))}
    </span>
    <span className="rounded-md bg-[#fdecd6] px-[7px] py-0.5 text-[11px] font-bold whitespace-nowrap text-[#b5651d]" title="Keluar: input packing + transfer/switch keluar">
      ▼ {fmt(wOut(t))}
    </span>
  </div>
)

/** Tab WIP line (data asli): saldo WIP per line per PO pada 1 tanggal (awal, masuk, keluar, akhir).
 * exportable: tampilkan tombol Export Excel (.xlsx) per size (layar manager). */
export default function WipLineTab({ exportable = false }: { exportable?: boolean }) {
  const today = ymd(useToday())
  const [day, setDay] = useState(() => ymd(startOfToday()))
  const [line, setLine] = useState('')
  const [po, setPo] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<{ l: string; po: string } | null>(null)
  const [data, setData] = useState<{ day: string; rows: Row[]; start: string } | null>(null)
  const [error, setError] = useState('')

  // ambil data tanggal terpilih, diperbarui tiap 10 detik
  useEffect(() => {
    let live = true
    const load = () =>
      api<{ rows: ApiRow[]; start: string }>(`/report/wip?date=${day}`)
        .then((res) => {
          if (!live) return
          const rows = res.rows.map((r) => ({ ...r, akhir: r.awal + r.rcv - r.inp + r.undo + r.tin - r.tout + r.sin - r.sout }))
          setData({ day, rows, start: res.start })
          setError('')
        })
        .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil WIP line'))
    void load()
    const id = window.setInterval(load, 10_000)
    return () => {
      live = false
      window.clearInterval(id)
    }
  }, [day])

  const d0 = fromYmd(day)
  const minDay = data?.start || today
  const all = data?.day === day ? data.rows : null
  const qq = q.trim().toLowerCase()
  const rows = (all ?? []).filter((r) => (!line || r.line === line) && (!po || r.po === po) && matchText(qq, [r.po, r.ws, r.style, r.color, lineName(r.line)]))
  const T = tot(rows)
  const allLines = [...new Set((all ?? []).map((r) => r.line))].sort()
  const lines = allLines.filter((l) => rows.some((r) => r.line === l))
  const pos = [...new Set((all ?? []).map((r) => r.po))].sort()
  const prev = ymd(Math.max(d0 - DAY_MS, fromYmd(minDay)))

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-mute">Tanggal</span>
        <input type="date" className="inp h-[34px] w-[140px] px-2" value={day} min={minDay} max={today} onChange={(e) => setDay(e.target.value || today)} />
        <div className="flex rounded-[10px] border border-line bg-soft p-0.5">
          <button type="button" className="rounded-lg px-[11px] py-[5px] text-xs font-semibold text-ink2" onClick={() => setDay(prev)}>
            ‹ Kemarin
          </button>
          <button type="button" className="rounded-lg px-[11px] py-[5px] text-xs font-semibold text-ink2" onClick={() => setDay(today)}>
            Hari ini
          </button>
        </div>
        <SearchSelect
          value={line}
          onChange={setLine}
          className="w-[140px]"
          searchPlaceholder="Cari line…"
          options={[{ value: '', label: 'Semua line' }, ...allLines.map((l) => ({ value: l, label: lineName(l) }))]}
        />
        <SearchSelect value={po} onChange={setPo} className="w-[160px]" searchPlaceholder="Cari PO…" options={[{ value: '', label: 'Semua PO' }, ...pos.map((p) => ({ value: p, label: p }))]} />
        <SearchInput value={q} onChange={setQ} placeholder="Cari PO, WS, style, color…" className="h-[34px] min-w-[160px] flex-1" inputClassName="w-full" />
        {exportable && (
          <ExportButton
            loading={!all && !error}
            disabled={!rows.length}
            // file Excel dibuat di server dengan filter yang sama dengan layar
            path={`/report/wip/export?${new URLSearchParams({ date: day, line, po, q: q.trim() })}`}
            name={`wip_line_${day}.xlsx`}
          />
        )}
      </div>

      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      <div className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-ink2">
        <span>
          Total WIP {dm(d0)}: <b className="num text-ink">{fmt(T.akhir)}</b> pcs
        </span>
        <span>
          <i className="mr-1 inline-block h-2.5 w-2.5 rounded-[3px] bg-[#cfe5f6] align-[-1px]" />
          {exportable ? `Saldo awal (= akhir ${dm(d0 - DAY_MS)})` : 'Awal'}
        </span>
        <span>
          <i className="mr-1 inline-block h-2.5 w-2.5 rounded-[3px] bg-[#d3f0e3] align-[-1px]" />
          {exportable ? '▲ Masuk: WIP masuk, undo, transfer/switch masuk' : '▲ Masuk'}
        </span>
        <span>
          <i className="mr-1 inline-block h-2.5 w-2.5 rounded-[3px] bg-[#fde6cc] align-[-1px]" />
          {exportable ? '▼ Keluar: input packing, transfer/switch keluar' : '▼ Keluar'}
        </span>
        <span className="ml-auto text-mute">Klik kartu untuk detail</span>
      </div>

      <Scroll>
        {lines.length ? (
          // semua line berjajar ke samping (geser horizontal kalau banyak); lebar tetap ±1/6 layar walau line sedikit
          // kolom ditarik setinggi kolom terpanjang supaya kepala line (sticky) tetap terlihat saat digeser ke bawah
          <div className="grid auto-cols-[max(170px,calc((100%_-_2.5rem)/6))] grid-flow-col justify-start gap-2">
            {lines.map((l) => {
              const xs = rows.filter((r) => r.line === l)
              const col = lineColor(l)
              const lpos = [...new Set(xs.map((r) => r.po))].sort()
              return (
                <div key={l} className="flex min-w-0 flex-col gap-2">
                  <div
                    className="sticky top-0 z-[2] flex items-center justify-between rounded-xl px-2.5 py-2 text-white"
                    style={
                      {
                        background: `linear-gradient(135deg, ${col}, color-mix(in srgb, ${col} 70%, #3a3f6b))`,
                        boxShadow: exportable ? `0 3px 10px color-mix(in srgb, ${col} 35%, transparent)` : undefined,
                      } as CSSProperties
                    }
                  >
                    <b className="text-[12.5px]">{lineName(l)}</b>
                    <span className="num rounded-[10px] bg-white/25 px-2.5 py-0.5 text-xs font-bold">{fmt(tot(xs).akhir)}</span>
                  </div>
                  {lpos.map((p) => {
                    const t = tot(xs.filter((r) => r.po === p))
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setOpen({ l, po: p })}
                        className="flex min-w-0 flex-col gap-px rounded-xl bg-white px-3 py-2.5 text-left shadow-[0_1px_4px_rgba(30,40,70,.08)] hover:bg-[#eff7fd]"
                      >
                        <small className="text-[9.5px] font-bold tracking-[.06em] text-[#b3b9c6]">PO</small>
                        <b className="mb-2 text-[13.5px] leading-snug [overflow-wrap:anywhere]">{p || '-'}</b>
                        <small className="text-[9.5px] font-bold tracking-[.06em] text-[#b3b9c6]">WIP</small>
                        <b className="num mt-px mb-1.5 text-[28px] leading-[1.1] font-extrabold text-[#2f8f63]">{fmt(t.akhir)}</b>
                        <Chips t={t} />
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        ) : (
          all ? (
            <div className="p-[30px] text-center text-mute">Tidak ada WIP</div>
          ) : (
            // memuat: lingkaran berputar + kerangka kolom line & kartu PO
            <>
              <Loading text="Memuat WIP Line…" className="pt-1 pb-3 text-pri" />
              <div className="grid auto-cols-[max(170px,calc((100%_-_2.5rem)/6))] grid-flow-col items-start justify-start gap-2">
                {LINE_COLORS.map((col, i) => (
                  <div key={col} className="flex min-w-0 flex-col gap-2">
                    <div className="flex items-center justify-between rounded-xl px-2.5 py-2" style={{ background: col + '55' }}>
                      <span className="block h-3.5 w-14 animate-pulse rounded-md bg-white/60" />
                      <span className="block h-4 w-9 animate-pulse rounded-[10px] bg-white/60" />
                    </div>
                    {Array.from({ length: i % 2 ? 1 : 2 }, (_, j) => (
                      <div key={j} className="flex flex-col gap-1.5 rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_4px_rgba(30,40,70,.08)]">
                        <Skeleton className="h-2.5 w-6" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="mt-1 h-2.5 w-7" />
                        <Skeleton className="h-7 w-1/2" />
                        <div className="flex gap-1">
                          <Skeleton className="h-4 w-8" />
                          <Skeleton className="h-4 w-9" />
                          <Skeleton className="h-4 w-9" />
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )
        )}
      </Scroll>

      {open && all && (
        <WipDetailModal l={open.l} po={open.po} d0={d0} rows={all.filter((r) => r.line === open.l && r.po === open.po)} onClose={() => setOpen(null)} />
      )}
    </>
  )
}

const HEAD: [WipKey, string][] = [
  ['awal', 'Awal'],
  ['rcv', 'WIP masuk'],
  ['inp', 'Input'],
  ['undo', 'Undo'],
  ['tin', 'Trf masuk'],
  ['tout', 'Trf keluar'],
  ['sin', 'Sw masuk'],
  ['sout', 'Sw keluar'],
  ['akhir', 'Akhir'],
]
const NEG: WipKey[] = ['inp', 'tout', 'sout']
const POS: WipKey[] = ['rcv', 'undo', 'tin', 'sin']

function Cell({ k, v }: { k: WipKey; v: number }) {
  const edge = k === 'awal' || k === 'akhir'
  if (!v && !edge) return <td className="r num text-[#c5cad4]">·</td>
  const neg = NEG.includes(k)
  const pos = POS.includes(k)
  return (
    <td className={cn('r num', edge && 'bg-[#f7f8fc] font-bold', neg && 'text-bad', pos && 'text-ok')}>
      {neg ? '−' : pos ? '+' : ''}
      {fmt(v)}
    </td>
  )
}

/** Detail WIP 1 line · 1 PO: ringkasan + tabel per WS · color · size. */
function WipDetailModal({ l, po, d0, rows, onClose }: { l: string; po: string; d0: number; rows: Row[]; onClose: () => void }) {
  const t = tot(rows)
  const wss = [...new Set(rows.map(wsKey))]
  const dests = [...new Set(rows.map((r) => r.dest).filter(Boolean))].join(', ')
  const sign = (n: number) => (n > 0 ? '+' : '') + fmt(n)
  const sm: [string, string, string][] = [
    ['Saldo awal', fmt(t.awal), ''],
    ['WIP masuk', fmt(t.rcv), '+'],
    ['Input packing', fmt(t.inp), '−'],
    ['Undo', fmt(t.undo), '+'],
    ['Transfer', sign(t.tin - t.tout), '±'],
    ['Switch PO', sign(t.sin - t.sout), '±'],
    ['Saldo akhir', fmt(t.akhir), '='],
  ]
  return (
    <Modal title={`WIP ${lineName(l)} · PO ${po}`} subtitle={`${dm(d0)}${dests ? ` · ✈ ${dests}` : ''} · ${wss.length} WS`} width={980} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-soft px-3.5 py-2">
        {sm.map(([lb, v, sg], i) => (
          <div key={lb} className="flex items-center gap-2">
            {i > 0 && <span className="text-[15px] font-bold text-mute">{sg}</span>}
            <div className="flex flex-col px-1.5">
              <small className="text-[10.5px] font-semibold text-mute">{lb}</small>
              <b className={cn('num', i === 0 || i === 6 ? 'text-xl text-pri' : 'text-base')}>{v}</b>
            </div>
          </div>
        ))}
      </div>
      <div className="ttl mt-3.5 mb-1.5">Per WS · size</div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>WS / size</th>
              {HEAD.map(([k, lb]) => (
                <th key={k} className="r whitespace-nowrap">
                  {lb}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {wss.map((w) => {
              const xs = rows.filter((r) => wsKey(r) === w).sort((x, y) => sortSizes(x.size, y.size))
              const m = xs[0]
              const st = tot(xs)
              return [
                <tr key={w} className="bg-pri2">
                  <td className="whitespace-nowrap">
                    <ColorDot color={colorHex(m.color)} size={8} /> <b>{m.color || '-'}</b>{' '}
                    <small className="text-mute">
                      WS {m.ws || '-'} · {m.style}
                    </small>
                  </td>
                  {WK.map((k) => (
                    <td key={k} className="r num">
                      <b>{fmt(st[k])}</b>
                    </td>
                  ))}
                </tr>,
                ...xs.map((r) => (
                  <tr key={`${w}~${r.ppic_master_so_id}~${r.so_det_id}`}>
                    <td className="pl-6!">
                      <b>{r.size || '-'}</b>
                      {r.dest && dests.includes(',') && <small className="ml-1 text-mute">{r.dest}</small>}
                    </td>
                    {WK.map((k) => (
                      <Cell key={k} k={k} v={r[k]} />
                    ))}
                  </tr>
                )),
              ]
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  )
}
