import { useEffect, useState } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import FilterSegment from '../../../components/ui/FilterSegment'
import Modal from '../../../components/ui/Modal'
import ProgressBar from '../../../components/ui/ProgressBar'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { cn, dm, fmt, pct, sum } from '../../../lib/format'
import { colorHex, sortSizes } from '../../../store/packingStore'
import { lineName, matchText, type Item } from '../apiTypes'
import { fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { shipDaysOf, shipLabel } from '../../../lib/ship'
import { Foot, LoadingRow, Scroll } from '../ui'
import { usePager } from '../usePager'
import { CartonGridSkeleton } from '../../../components/ui/Loading'

type View = 'line' | 'po' | 'ctn'
type PoRow = { po: string; dest: string; tgl_shipment: string | null; ws: number; order: number; packed: number; cartons: number; full_cartons: number }
type DayRow = Item & { line: string; packing_list_id: number; no_carton: number; qty: number; carton_filled: number; carton_target: number }
export type PlRow = Item & { packing_list_id: number; no_carton: number; tipe_pack: string; qty: number; filled: number; filled_by?: Record<string, number> }

const poKey = (r: { po: string; dest: string }) => `${r.po}\u0001${r.dest}`
const wsKey = (r: Item) => `${r.ws}~${r.color}`
/** Kotak karton per halaman (kotaknya kecil, jadi lebih banyak dari baris tabel). */
const CTN_PAGE = 120
const ERR ='shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]'

/** Titik warna tiap WS · color. */
const ColorDots = ({ colors }: { colors: string[] }) => (
  <span className="inline-flex gap-0.5 align-middle">
    {colors.map((c) => (
      <ColorDot key={c} color={colorHex(c)} size={8} />
    ))}
  </span>
)

/** Pill H-n menuju shipment: merah ≤ 2 hari, kuning ≤ 5 hari (kalau belum selesai). */
function ShipPill({ ship, done }: { ship: string; done: boolean }) {
  const today = useToday()
  const n = shipDaysOf(ship, today)
  const c = n <= 2 && !done ? ['#fde4e4', '#c94a4a'] : n <= 5 && !done ? ['#fff1dc', '#a86d14'] : ['#e6f5ef', '#2f9e84']
  return (
    <span className="pill font-bold" style={{ background: c[0], color: c[1] }}>
      {n === 0 ? 'H' : n > 0 ? 'H-' + n : 'H+' + -n}
    </span>
  )
}

/** Ambil data API; dimuat ulang tiap 10 detik dan saat url berubah. */
function useApi<T>(url: string | null) {
  const [state, setState] = useState<{ url: string; data: T } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!url) return
    let live = true
    const load = () =>
      api<T>(url)
        .then((data) => live && (setState({ url, data }), setError('')))
        .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil data'))
    void load()
    const id = window.setInterval(load, 10_000)
    return () => {
      live = false
      window.clearInterval(id)
    }
  }, [url])
  return { data: state && state.url === url ? state.data : null, error }
}

/** Tab Progress (data asli): input per line (per tanggal), progress per PO, dan isi per karton. */
export default function ProgressTab() {
  const today = ymd(useToday())
  const [view, setView] = useState<View>('line')
  const [day, setDay] = useState(() => ymd(startOfToday()))
  const [pk, setPk] = useState('')
  const [poQ, setPoQ] = useState('')
  const pos = useApi<{ rows: PoRow[] }>(view === 'line' ? null : '/leader/progress/pos')
  const poRows = pos.data?.rows ?? []
  const sel = poRows.find((p) => poKey(p) === pk) ?? poRows[0]

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <FilterSegment
          value={view}
          onChange={setView}
          options={[
            { key: 'line', label: 'Input per line' },
            { key: 'po', label: 'Per PO' },
            { key: 'ctn', label: 'Per karton' },
          ]}
        />
        {view === 'po' && (
          <SearchInput value={poQ} onChange={setPoQ} placeholder="Cari PO, destinasi, shipment…" className="h-[34px] min-w-[220px] flex-1" inputClassName="w-full" />
        )}
        {view === 'ctn' && (
          <SearchSelect
            value={sel ? poKey(sel) : ''}
            onChange={setPk}
            className="w-[200px]"
            placeholder={pos.data ? 'Tidak ada PO' : 'Memuat…'}
            searchPlaceholder="Cari PO…"
            options={poRows.map((p) => ({ value: poKey(p), label: p.po }))}
          />
        )}
        {view === 'line' && (
          <>
            <span className="ml-auto text-[11px] text-mute">Tanggal</span>
            <input type="date" className="inp h-[34px] w-[140px] px-2" value={day} max={today} onChange={(e) => setDay(e.target.value || today)} />
            {day !== today && (
              <button type="button" className="btn btn-sm" onClick={() => setDay(today)}>
                Hari ini
              </button>
            )}
          </>
        )}
      </div>
      {view !== 'line' && pos.error && <div className={ERR}>{pos.error}</div>}
      {/* tiap tampilan punya area scroll sendiri + baris halaman di bawah */}
      {view === 'line' && <PerLine key={day} day={day} />}
      {view === 'po' && (
        <PerPo
          key={poQ}
          q={poQ}
          rows={pos.data ? poRows : null}
          onPick={(p) => {
            setPk(poKey(p))
            setView('ctn')
          }}
        />
      )}
      {view === 'ctn' && sel && <PerCarton key={poKey(sel)} p={sel} />}
      {view === 'ctn' && !sel && (
        <Scroll>{pos.data ? <div className="p-[30px] text-center text-mute">Tidak ada PO</div> : !pos.error && <CartonGridSkeleton />}</Scroll>
      )}
    </>
  )
}

/** Input per line pada 1 tanggal: line -> PO -> karton -> isi (WS · color · size qty). */
function PerLine({ day }: { day: string }) {
  const { data, error } = useApi<{ rows: DayRow[] }>(`/leader/progress/day?date=${day}`)
  const today = useToday()
  const d0 = fromYmd(day)
  const tgl = d0 === today ? 'hari ini' : dm(d0)
  const sc = data?.rows ?? []
  const allLines = [...new Set(sc.map((x) => x.line))].sort()
  // 1 halaman = beberapa kelompok line · PO; judul line tampil lagi di halaman berikutnya
  const groups = allLines.flatMap((l) => [...new Set(sc.filter((x) => x.line === l).map(poKey))].map((k) => ({ l, k })))
  const pager = usePager(groups)
  const lines = [...new Set(pager.rows.map((g) => g.l))]

  return (
    <>
      {error && <div className={ERR}>{error}</div>}
      <Scroll>
      <table className="tbl">
        <thead>
          <tr>
            <th className="w-[150px]">Line / PO</th>
            <th className="w-[74px]">Karton</th>
            <th>Isi yang diinput (WS · color · size qty)</th>
            <th className="r w-14">Pcs</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const xs = sc.filter((x) => x.line === l)
            const allPks = [...new Set(xs.map(poKey))]
            const pks = pager.rows.filter((g) => g.l === l).map((g) => g.k)
            return [
              <tr key={l}>
                <td colSpan={3} className="border-t-[6px] border-t-white bg-soft">
                  <span className="pill bg-pri2 text-xs text-ink">{lineName(l)}</span>{' '}
                  <span className="text-[11.5px] text-mute">
                    {allPks.length} PO · {new Set(xs.map((x) => poKey(x) + '#' + x.no_carton)).size} karton
                  </span>
                </td>
                <td className="r num border-t-[6px] border-t-white bg-soft">
                  <b>{sum(xs, (x) => x.qty)}</b>
                </td>
              </tr>,
              ...pks.flatMap((k) => {
                const ys = xs.filter((x) => poKey(x) === k)
                const p = ys[0]
                const ns = [...new Set(ys.map((x) => x.no_carton))].sort((a, b) => a - b)
                return ns.map((n, i) => {
                  const zs = ys.filter((x) => x.no_carton === n)
                  const c = zs[0]
                  const full = c.carton_target > 0 && c.carton_filled >= c.carton_target
                  const wss = [...new Set(zs.map(wsKey))]
                  return (
                    <tr key={l + k + n} className={cn('align-top', i > 0 && '[&>td]:border-t [&>td]:border-dashed [&>td]:border-t-line')}>
                      {i === 0 && (
                        <td rowSpan={ns.length} className="pl-[18px]! align-top">
                          <div className="[overflow-wrap:anywhere]">
                            <ColorDots colors={[...new Set(ys.map((x) => x.color))]} /> <b>{p.po}</b>
                          </div>
                          {p.dest && <small className="text-mute">✈ {p.dest}</small>}
                          <div className="num mt-0.5 text-[11px] text-ink2">
                            {sum(ys, (x) => x.qty)} pcs · {ns.length} karton
                          </div>
                        </td>
                      )}
                      <td>
                        <b>#{n}</b>
                        <div className={cn('text-[10.5px] whitespace-nowrap', full ? 'text-ok' : 'text-mute')}>{full ? '✓ full' : `${c.carton_filled}/${c.carton_target}`}</div>
                      </td>
                      <td>
                        {wss.map((w) => {
                          const ws = zs.filter((x) => wsKey(x) === w).sort((a, b) => sortSizes(a.size, b.size))
                          const m = ws[0]
                          return (
                            <div key={w} className="flex min-h-5 items-center gap-1.5 [&+&]:mt-[3px]">
                              <ColorDot color={colorHex(m.color)} size={8} />
                              <span className="w-[165px] shrink-0 truncate text-[11.5px] font-semibold">
                                {m.color || '-'} <small className="font-medium text-mute">WS {m.ws || '-'}</small>
                              </span>
                              <span className="flex flex-wrap gap-[3px]">
                                {ws.map((x) => (
                                  <span key={x.packing_list_id} className="rounded-md bg-soft px-1.5 py-px text-[11px] text-ink2">
                                    {x.size} <b className="text-pri">{x.qty}</b>
                                  </span>
                                ))}
                              </span>
                            </div>
                          )
                        })}
                      </td>
                      <td className="r num">
                        <b>{sum(zs, (x) => x.qty)}</b>
                      </td>
                    </tr>
                  )
                })
              }),
            ]
          })}
          {data && !allLines.length && (
            <tr>
              <td colSpan={4} className="p-[30px] text-center text-mute">
                Tidak ada input {tgl}
              </td>
            </tr>
          )}
          {!data && !error && (
            <LoadingRow colSpan={4} />
          )}
        </tbody>
      </table>
      </Scroll>
      <Foot
        info={
          <>
            <b className="text-ink">Total {tgl}: {fmt(sum(sc, (x) => x.qty))} pcs</b> · {allLines.length} line · {groups.length} PO
          </>
        }
      >
        {pager.bar}
      </Foot>
    </>
  )
}

/** Progress PO aktif (punya output rfts sejak tanggal awal saldo), urut shipment terdekat. Klik baris -> per karton. */
function PerPo({ rows, q, onPick }: { rows: PoRow[] | null; q: string; onPick: (p: PoRow) => void }) {
  const qq = q.trim().toLowerCase()
  // cari di PO, destinasi, dan shipment (tanggal "2026-12-21" maupun label "Sen, 21 Des")
  const ps = (rows ?? []).filter((p) => matchText(qq, [p.po, p.dest, p.tgl_shipment ?? '', p.tgl_shipment ? shipLabel(p.tgl_shipment, true) : '']))
  const pager = usePager(ps)
  return (
    <>
    <Scroll>
    <table className="tbl">
      <thead>
        <tr>
          <th>PO</th>
          <th>Destinasi</th>
          <th>Shipment</th>
          <th className="w-[24%]">Progress</th>
          <th className="r">Packing / order</th>
          <th className="r">Karton full</th>
        </tr>
      </thead>
      <tbody>
        {pager.rows.map((p) => {
          const v = pct(p.packed, p.order)
          return (
            <tr key={poKey(p)} className="cursor-pointer hover:bg-[#fafbfd]" onClick={() => onPick(p)}>
              <td>
                <b className="[overflow-wrap:anywhere]">{p.po}</b> <small className="whitespace-nowrap text-mute">{p.ws} WS</small>
              </td>
              <td className="whitespace-nowrap text-ink2">{p.dest || '-'}</td>
              <td className="whitespace-nowrap">
                {p.tgl_shipment ? (
                  <>
                    <b className="text-xs">{shipLabel(p.tgl_shipment, true)}</b> <ShipPill ship={p.tgl_shipment} done={v >= 100} />
                  </>
                ) : (
                  <span className="text-mute">-</span>
                )}
              </td>
              <td>
                <div className="flex items-center gap-2">
                  <ProgressBar value={v} color={v >= 100 ? 'var(--color-ok)' : 'var(--color-pri)'} className="flex-1" />
                  <b className="num w-[34px] text-right">{v}%</b>
                </div>
              </td>
              <td className="r num whitespace-nowrap">
                {fmt(p.packed)} / {fmt(p.order)}
              </td>
              <td className="r num">
                {p.full_cartons} / {p.cartons}
              </td>
            </tr>
          )
        })}
        {rows && !ps.length && (
          <tr>
            <td colSpan={6} className="p-[30px] text-center text-mute">
              {qq ? 'Tidak ada PO yang cocok' : 'Tidak ada PO'}
            </td>
          </tr>
        )}
        {!rows && (
          <LoadingRow colSpan={6} />
        )}
      </tbody>
    </table>
    </Scroll>
    <Foot
      info={
        <>
          <b className="text-ink">Total {ps.length} PO</b> · packing {fmt(sum(ps, (p) => p.packed))} / {fmt(sum(ps, (p) => p.order))} pcs · karton full{' '}
          {fmt(sum(ps, (p) => p.full_cartons))} / {fmt(sum(ps, (p) => p.cartons))}
        </>
      }
    >
      {pager.bar}
    </Foot>
    </>
  )
}

export type CtnState = 'full' | 'part' | 'empty'
export type Ctn = { n: number; slots: PlRow[]; filled: number; target: number; type: string; st: CtnState }

/** Semua karton 1 PO: full / terisi sebagian / belum diisi. */
function PerCarton({ p }: { p: PoRow }) {
  const { data, error } = useApi<{ rows: PlRow[] }>(`/leader/progress/cartons?po=${encodeURIComponent(p.po)}&dest=${encodeURIComponent(p.dest)}`)
  const [f, setF] = useState<'all' | CtnState>('all')
  const [cq, setCq] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const rows = data?.rows ?? []
  const nums = [...new Set(rows.map((r) => r.no_carton))].sort((a, b) => a - b)
  const all: Ctn[] = nums.map((n) => {
    const slots = rows.filter((r) => r.no_carton === n)
    const filled = sum(slots, (r) => Math.min(r.filled, r.qty))
    const target = sum(slots, (r) => r.qty)
    return { n, slots, filled, target, type: slots[0].tipe_pack, st: target > 0 && filled >= target ? 'full' : filled > 0 ? 'part' : 'empty' }
  })
  const cnt = (k: CtnState) => all.filter((c) => c.st === k).length
  // cari no karton: "12" / "#12" (persis; 2 angka atau lebih juga mencocokkan sebagian, mis. "12" -> 12, 112, 120)
  const nq = cq.replace(/#/g, '').trim()
  const cs = all.filter((c) => (f === 'all' || c.st === f) && matchText(nq, [c.n]))
  const pager = usePager(cs, CTN_PAGE)
  const colors = [...new Set(rows.map((r) => r.color))]
  const multiWs = new Set(rows.map(wsKey)).size > 1
  const filled = sum(all, (c) => c.filled)
  const target = sum(all, (c) => c.target)
  const oc = all.find((c) => c.n === open)

  return (
    <>
      {error && <div className={cn(ERR, 'mb-2')}>{error}</div>}
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2.5 text-xs text-ink2">
        <span>
          <ColorDots colors={colors} /> <b className="text-ink">PO {p.po}</b>
          {p.dest && <> ✈ {p.dest}</>} · {pct(filled, target)}%
        </span>
        <SearchInput
          value={cq}
          onChange={(v) => (setCq(v), pager.reset())}
          placeholder="Cari no karton…"
          className="ml-auto h-[34px] w-[170px]"
          inputClassName="w-full"
        />
        <div>
          <FilterSegment
            value={f}
            onChange={(v) => (setF(v), pager.reset())}
            options={[
              { key: 'all', label: 'Semua', count: all.length },
              { key: 'full', label: 'Full', count: cnt('full') },
              { key: 'part', label: 'Terisi sebagian', count: cnt('part') },
              { key: 'empty', label: 'Belum diisi', count: cnt('empty') },
            ]}
          />
        </div>
      </div>
      <div className="mb-2.5 flex shrink-0 flex-wrap items-center gap-3 text-[11.5px] text-ink2">
        <div className="flex h-2 min-w-[120px] flex-1 gap-0.5 overflow-hidden rounded-[5px]">
          <i style={{ flex: cnt('full') }} className="bg-[#7fcdb2]" />
          <i style={{ flex: cnt('part') }} className="bg-[#f3c77f]" />
          <i style={{ flex: cnt('empty') }} className="bg-[#e3e7ee]" />
        </div>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <b className="h-2.5 w-2.5 rounded-[3px] bg-[#7fcdb2]" />
          Full {cnt('full')}
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <b className="h-2.5 w-2.5 rounded-[3px] bg-[#f3c77f]" />
          Sebagian {cnt('part')}
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <b className="h-2.5 w-2.5 rounded-[3px] bg-[#e3e7ee]" />
          Belum {cnt('empty')}
        </span>
      </div>
      <Scroll>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-[7px] p-[3px]">
        {pager.rows.map((c) => {
          const cws = [...new Set(c.slots.map((s) => s.color))]
          return (
            <button
              key={c.n}
              type="button"
              onClick={() => setOpen(c.n)}
              className={cn(
                'relative flex h-[52px] flex-col items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] text-[13.5px] leading-[1.15] font-bold',
                c.st === 'full' && 'border-[#c6e7da] bg-[#e8f6f0] text-[#2f9e84]',
                c.st === 'part' && 'border-[#f5e0bb] bg-[#fff7ea] text-[#9a6a1d]',
                c.st === 'empty' && 'border-[#e6e9ef] bg-[#fafbfc] text-ink2',
              )}
            >
              #{c.n}
              <small className="text-[9.5px] font-semibold opacity-80">{c.st === 'full' ? '✓ full' : c.filled ? `${c.filled}/${c.target}` : 'kosong'}</small>
              {multiWs && (
                <span className="absolute top-1 right-1 flex gap-0.5">
                  {cws.map((w) => (
                    <span key={w} className="h-1.5 w-1.5 rounded-full" style={{ background: colorHex(w) }} />
                  ))}
                </span>
              )}
              {c.st === 'part' && <i className="absolute bottom-0 left-0 h-1 bg-[#efb45f]" style={{ width: `${pct(c.filled, c.target)}%` }} />}
            </button>
          )
        })}
        {data && !cs.length && <div className="col-span-full p-[30px] text-center text-mute">{nq ? `Karton #${nq} tidak ditemukan` : 'Tidak ada karton'}</div>}
        {!data && !error && <CartonGridSkeleton />}
      </div>
      </Scroll>
      <Foot
        info={
          <>
            <b className="text-ink">{fmt(cs.length)} karton</b> · terisi {fmt(filled)} / {fmt(target)} pcs
          </>
        }
      >
        {pager.bar}
      </Foot>
      {oc && <CartonModal p={p} c={oc} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Isi 1 karton: target & terisi per WS · size, dan siapa (line) yang mengisi. */
export function CartonModal({ p, c, onClose }: { p: { po: string; dest: string }; c: Ctn; onClose: () => void }) {
  const by: Record<string, number> = {}
  c.slots.forEach((s) => Object.entries(s.filled_by ?? {}).forEach(([l, v]) => (by[l] = (by[l] ?? 0) + v)))
  const lines = Object.entries(by).filter(([, v]) => v > 0)
  const full = c.st === 'full'
  return (
    <Modal title={`Karton #${c.n} · PO ${p.po}`} subtitle={[c.type, p.dest && `✈ ${p.dest}`].filter(Boolean).join(' · ')} width={620} onClose={onClose}>
      <div className="mb-1.5 flex justify-between text-xs text-ink2">
        <span>{full ? <span className="pill pill-ok">Full</span> : <span className="pill pill-warn">Belum full</span>}</span>
        <span>
          <b className="num text-[15px] text-ink">{c.filled}</b> / {c.target} pcs
        </span>
      </div>
      <ProgressBar value={pct(c.filled, c.target)} color={full ? 'var(--color-ok)' : 'var(--color-pri)'} className="mb-3" />
      <table className="tbl">
        <thead>
          <tr>
            <th>Color · WS</th>
            <th>Size</th>
            <th className="r">Terisi</th>
            <th className="r">Target</th>
          </tr>
        </thead>
        <tbody>
          {[...c.slots]
            .sort((a, b) => wsKey(a).localeCompare(wsKey(b)) || sortSizes(a.size, b.size))
            .map((x) => (
              <tr key={x.packing_list_id}>
                <td className="whitespace-nowrap">
                  <ColorDot color={colorHex(x.color)} size={8} /> <b>{x.color || '-'}</b> <small className="text-mute">WS {x.ws || '-'}</small>
                </td>
                <td>
                  <b>{x.size}</b>
                </td>
                <td className={cn('r num', x.filled >= x.qty && 'text-ok')}>{x.filled}</td>
                <td className="r num">{x.qty}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <div className="mt-3 text-xs text-ink2">
        Diisi oleh:{' '}
        {lines.length
          ? lines.map(([l, v], i) => (
              <span key={l}>
                {i > 0 && ' · '}
                <b>{lineName(l)}</b> ({v})
              </span>
            ))
          : 'belum ada'}
      </div>
    </Modal>
  )
}
