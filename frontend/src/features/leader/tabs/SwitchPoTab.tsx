import { useCallback, useEffect, useState } from 'react'
import FilterSegment from '../../../components/ui/FilterSegment'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { cn, dm, fmt, sum } from '../../../lib/format'
import { sortSizes } from '../../../store/packingStore'
import { ItemBlock, LinePill } from '../apiUi'
import { lineName, matchText, type Item } from '../apiTypes'
import { DAY_MS, fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { DateRange, DateTime, Empty, LoadingRow, Foot, Scroll, Stepper } from '../ui'
import { usePager } from '../usePager'

type Line = { username: string; name: string }
type PoRow = Item & { ppic_master_so_id: number; so_det_id: number; saldo: number }
type HistRow = { at: number; line: string; from: Item; to: Item; qty: number; by: string }

/** 1 pilihan "PO · WS · color" = beberapa size (1 baris ppic_master_so = 1 size). */
const groupKey = (r: Item) => `${r.po}~${r.ws}~${r.color}`
const sameSize = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const Label = ({ children }: { children: string }) => <label className="mb-1 block text-[11px] font-semibold text-mute">{children}</label>

type Props = {
  toast: (msg: string, bad?: boolean) => void
  /** Dipanggil setelah switch tersimpan (perbarui badge tab). */
  onChanged: () => void
  /** Jumlah switch PO hari ini (badge riwayat). */
  todayCount: number | null
}

/** Tab Switch PO (data asli): pindahkan saldo WIP 1 line dari PO/WS asal ke PO/WS lain, per size. */
export default function SwitchPoTab({ toast, onChanged, todayCount }: Props) {
  const [view, setView] = useState<'form' | 'hist'>('form')
  const [lines, setLines] = useState<Line[] | null>(null)
  const [line, setLine] = useState('')
  const [saldo, setSaldo] = useState<PoRow[] | null>(null)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [targets, setTargets] = useState<{ key: string; rows: PoRow[] } | null>(null)
  const [q, setQ] = useState<Record<number, number>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // daftar line (akun operator)
  useEffect(() => {
    api<{ rows: Line[] }>('/leader/lines')
      .then((res) => {
        setLines(res.rows)
        setLine((l) => l || res.rows[0]?.username || '')
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Gagal mengambil daftar line'))
  }, [])

  const loadSaldo = useCallback(async () => {
    if (!line) return
    try {
      const res = await api<{ rows: PoRow[] }>(`/leader/saldo?line=${encodeURIComponent(line)}`)
      setSaldo(res.rows)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengambil saldo WIP')
    }
  }, [line])

  useEffect(() => {
    const t = window.setTimeout(loadSaldo, 0)
    return () => window.clearTimeout(t)
  }, [loadSaldo])

  // PO asal (yang masih ada saldonya di line ini)
  const avail = (saldo ?? []).filter((r) => r.saldo > 0)
  const groups = [...new Map(avail.map((r) => [groupKey(r), r])).values()]
  const aSel = groups.some((r) => groupKey(r) === a) ? a : groups[0] ? groupKey(groups[0]) : ''
  const src = avail.filter((r) => groupKey(r) === aSel).sort((x, y) => sortSizes(x.size, y.size))
  const A = src[0]
  const srcId = A?.ppic_master_so_id ?? 0

  // kandidat PO tujuan: PO lain dengan style sama (dari server)
  useEffect(() => {
    if (!srcId) return
    let live = true
    api<{ rows: PoRow[] }>(`/leader/switch/targets?ppic_master_so_id=${srcId}`)
      .then((res) => live && setTargets({ key: aSel, rows: res.rows }))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil PO tujuan'))
    return () => {
      live = false
    }
  }, [srcId, aSel])

  const seg = (
    <FilterSegment
      value={view}
      onChange={setView}
      options={[
        { key: 'form', label: 'Switch' },
        { key: 'hist', label: 'Riwayat', count: todayCount ?? undefined },
      ]}
    />
  )
  const tRows = targets?.key === aSel ? targets.rows : null
  // tujuan hanya PO yang punya minimal 1 size sama dengan PO asal
  const tGroups = [...new Map((tRows ?? []).filter((t) => src.some((s) => sameSize(s.size, t.size))).map((t) => [groupKey(t), t])).values()]
  const bSel = tGroups.some((t) => groupKey(t) === b) ? b : tGroups[0] ? groupKey(tGroups[0]) : ''
  const B = tGroups.find((t) => groupKey(t) === bSel)
  // pasangan size: asal -> tujuan
  const pairs = B
    ? src.flatMap((s) => {
        const t = (tRows ?? []).find((x) => groupKey(x) === bSel && sameSize(x.size, s.size))
        return t ? [{ s, t }] : []
      })
    : []
  const saldoOf = (r: PoRow) => sum((saldo ?? []).filter((x) => x.ppic_master_so_id === r.ppic_master_so_id && x.so_det_id === r.so_det_id), (x) => x.saldo)
  const tot = sum(pairs, (p) => Math.min(q[p.s.ppic_master_so_id] ?? 0, p.s.saldo))
  const lineOpts = (lines ?? []).map((l) => ({ value: l.username, label: lineName(l.username) }))
  const sameColor = A && B && B.color.trim().toLowerCase() === A.color.trim().toLowerCase()
  const pager = usePager(pairs)

  if (view === 'hist')
    return (
      <>
        <div className="shrink-0">{seg}</div>
        <SwitchHistory />
      </>
    )

  async function submit() {
    if (!A || !B) return
    setSaving(true)
    try {
      const res = await api<{ switched: number }>('/leader/switch', {
        method: 'POST',
        body: {
          line,
          items: pairs
            .filter((p) => (q[p.s.ppic_master_so_id] ?? 0) > 0)
            .map((p) => ({
              from_ppic_master_so_id: p.s.ppic_master_so_id,
              from_so_det_id: p.s.so_det_id,
              to_ppic_master_so_id: p.t.ppic_master_so_id,
              to_so_det_id: p.t.so_det_id,
              qty: Math.min(q[p.s.ppic_master_so_id], p.s.saldo),
            })),
        },
      })
      setQ({})
      toast(`⇆ Switch PO ${res.switched} pcs · PO ${A.po} → PO ${B.po}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal switch PO', true)
    } finally {
      setSaving(false)
      onChanged()
      void loadSaldo()
    }
  }

  return (
    <>
      {/* atas: Switch | Riwayat, keterangan PO asal -> tujuan di paling kanan */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {seg}
        {A && B && (
          // status saja; detail asal -> tujuan di tooltip
          <span
            className={cn('pill ml-auto', sameColor ? 'pill-ok' : 'pill-warn')}
            title={`${A.color} · ${A.style} (PO ${A.po}) → ${B.color} · ${B.style} (PO ${B.po})`}
          >
            {sameColor ? '✓ style & color sama' : '⚠ color beda, pastikan barang memang sama'}
          </span>
        )}
      </div>
      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      <div className="grid shrink-0 grid-cols-1 items-end gap-2.5 sm:grid-cols-[0.6fr_1.4fr_28px_1.4fr]">
        <div>
          <Label>Line</Label>
          <SearchSelect
            value={line}
            onChange={(v) => {
              setLine(v)
              setSaldo(null)
              setQ({})
              pager.reset()
            }}
            searchPlaceholder="Cari line…"
            options={lineOpts}
          />
        </div>
        <div>
          <Label>{`Dari PO · WS (saldo ${line ? lineName(line) : 'line'} keluar)`}</Label>
          <SearchSelect
            value={aSel}
            onChange={(v) => {
              setA(v)
              setB('')
              setQ({})
              pager.reset()
            }}
            placeholder={saldo ? 'Tidak ada saldo' : 'Memuat…'}
            searchPlaceholder="Cari PO, WS, color…"
            options={groups.map((r) => ({
              value: groupKey(r),
              label: `${r.po} · ${r.ws} · ${r.color} (${fmt(sum(avail.filter((x) => groupKey(x) === groupKey(r)), (x) => x.saldo))})`,
            }))}
          />
        </div>
        <div className="hidden h-[34px] place-items-center text-lg text-mute sm:grid">→</div>
        <div>
          <Label>{`Ke PO · WS (saldo ${line ? lineName(line) : 'line'} masuk)`}</Label>
          <SearchSelect
            value={bSel}
            onChange={(v) => {
              setB(v)
              setQ({})
              pager.reset()
            }}
            placeholder={!A ? '-' : tRows ? 'Tidak ada PO lain dengan style ini' : 'Memuat…'}
            searchPlaceholder="Cari PO, WS, color…"
            options={tGroups.map((t) => ({
              value: groupKey(t),
              label: `${A && t.color.trim().toLowerCase() === A.color.trim().toLowerCase() ? '★ ' : ''}${t.po} · ${t.ws} · ${t.color}`,
            }))}
          />
        </div>
      </div>

      <Scroll fit>
        <table className="tbl">
          <thead>
            <tr>
              <th>Size</th>
              <th className="r">Saldo PO {A?.po ?? '-'}</th>
              <th className="r">Saldo PO {B?.po ?? '-'}</th>
              <th className="text-center!">Qty switch</th>
              <th>Setelah switch</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map(({ s, t }) => {
              const sa = s.saldo
              const sb = saldoOf(t)
              const n = Math.min(q[s.ppic_master_so_id] ?? 0, sa)
              return (
                <tr key={s.ppic_master_so_id}>
                  <td>
                    <b>{s.size}</b>
                  </td>
                  <td className="r num">{fmt(sa)}</td>
                  <td className="r num">{fmt(sb)}</td>
                  <td className="text-center">
                    <Stepper value={n} max={sa} onChange={(v) => setQ((o) => ({ ...o, [s.ppic_master_so_id]: v }))} />
                  </td>
                  <td className="num text-xs whitespace-nowrap">
                    {n ? (
                      <>
                        {A!.po} <span className="text-bad">{fmt(sa - n)}</span> · {B!.po} <span className="text-ok">{fmt(sb + n)}</span>
                      </>
                    ) : (
                      <span className="text-mute">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
            {saldo && !A && <Empty colSpan={5}>{lineName(line)} belum punya saldo WIP</Empty>}
            {A && tRows && !B && <Empty colSpan={5}>Tidak ada PO lain dengan style & size yang sama</Empty>}
            {(!saldo || (A && !tRows)) && <LoadingRow colSpan={5} />}
          </tbody>
        </table>
      </Scroll>

      <Foot
        hint={!(tot && A && B)}
        info={
          tot && A && B ? (
            <>
              <b className="text-ink">{tot} pcs</b> saldo {lineName(line)} pindah dari <b className="text-ink">PO {A.po}</b> ke <b className="text-ink">PO {B.po}</b>.
            </>
          ) : (
            `Pindahkan saldo WIP ${line ? lineName(line) : 'line'} dari satu PO/WS ke PO/WS lain.`
          )
        }
      >
        {pager.bar}
        <button type="button" className="btn btn-pri whitespace-nowrap" disabled={!tot || saving} onClick={submit}>
          {saving ? 'Menyimpan…' : `⇆ Switch ${tot || ''} pcs`}
        </button>
      </Foot>
    </>
  )
}

/** Riwayat switch PO (data asli). */
function SwitchHistory() {
  const [q, setQ] = useState('')
  const today = useToday()
  const [from, setFrom] = useState(() => ymd(startOfToday() - 9 * DAY_MS))
  const [to, setTo] = useState(() => ymd(startOfToday()))
  const [rows, setRows] = useState<HistRow[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api<{ rows: HistRow[] }>(`/leader/switch/history?from=${from}&to=${to}`)
      .then((res) => live && (setRows(res.rows), setError('')))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil riwayat'))
    return () => {
      live = false
    }
  }, [from, to])

  const qq = q.trim().toLowerCase()
  const xs = (rows ?? []).filter((x) =>
    matchText(qq, [lineName(x.line), x.from.po, x.from.ws, x.from.style, x.from.color, x.from.size, x.to.po, x.to.ws, x.to.color]),
  )
  const pager = usePager(xs)

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v)
            pager.reset()
          }}
          placeholder="Cari line, PO, WS, style, color, size…"
          className="h-[34px] min-w-[180px] flex-1"
          inputClassName="w-full"
        />
        <DateRange
          from={from}
          to={to}
          min="2020-01-01"
          max={ymd(today)}
          onChange={(f, t) => {
            setFrom(f)
            setTo(t)
            pager.reset()
          }}
        />
      </div>
      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}
      <Scroll fit>
        <table className="tbl">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Line</th>
              <th>Dari PO · WS</th>
              <th></th>
              <th>Ke PO · WS</th>
              <th>Size</th>
              <th className="r">Qty</th>
              <th>Oleh</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map((x, i) => (
              <tr key={x.at + x.line + x.from.po + x.to.po + x.from.size + i}>
                <td>
                  <DateTime t={x.at} />
                </td>
                <td className="whitespace-nowrap">
                  <LinePill u={x.line} />
                </td>
                <td>
                  <ItemBlock r={x.from} />
                </td>
                <td className="text-mute">→</td>
                <td>
                  <ItemBlock r={x.to} />
                </td>
                <td>
                  <b>{x.from.size}</b>
                </td>
                <td className="r num">
                  <b>{x.qty}</b>
                </td>
                <td className="whitespace-nowrap text-ink2">{x.by}</td>
              </tr>
            ))}
            {rows && !xs.length && <Empty colSpan={8}>Belum ada riwayat</Empty>}
            {!rows && <LoadingRow colSpan={8} />}
          </tbody>
        </table>
      </Scroll>
      <Foot
        info={
          <>
            <b className="text-ink">
              {xs.length} switch · {sum(xs, (x) => x.qty)} pcs
            </b>{' '}
            · {dm(fromYmd(from))}–{dm(fromYmd(to))}
          </>
        }
      >
        {pager.bar}
      </Foot>
    </>
  )
}
