import { useCallback, useEffect, useState } from 'react'
import FilterSegment from '../../../components/ui/FilterSegment'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { dm, fmt, sum } from '../../../lib/format'
import { sortSizes } from '../../../store/packingStore'
import { ItemBlock, LinePill } from '../apiUi'
import { lineName, matchText, type Item } from '../apiTypes'
import { DAY_MS, fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { DateRange, DateTime, Empty, LoadingRow, Foot, Scroll, Stepper } from '../ui'
import { usePager } from '../usePager'

type Line = { username: string; name: string }
type SaldoRow = Item & { ppic_master_so_id: number; so_det_id: number; saldo: number }
type HistRow = Item & { at: number; from_line: string; to_line: string; qty: number; by: string }

/**
 * 1 pilihan "PO · WS · color" = beberapa size (so_det).
 * Dikelompokkan dari teks PO, bukan ppic_master_so_id, karena 1 baris ppic_master_so = 1 size.
 */
const groupKey = (r: SaldoRow) => `${r.po}~${r.ws}~${r.color}`

const Label = ({ children }: { children: string }) => <label className="mb-1 block text-[11px] font-semibold text-mute">{children}</label>

type Props = {
  toast: (msg: string, bad?: boolean) => void
  /** Dipanggil setelah transfer tersimpan (perbarui badge tab). */
  onChanged: () => void
  /** Jumlah transfer hari ini (badge riwayat). */
  todayCount: number | null
}

/** Tab Transfer WIP (data asli): pindahkan saldo WIP 1 PO · WS · color dari line asal ke line tujuan, per size. */
export default function TransferTab({ toast, onChanged, todayCount }: Props) {
  const [view, setView] = useState<'form' | 'hist'>('form')
  const [lines, setLines] = useState<Line[] | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [saldoFrom, setSaldoFrom] = useState<SaldoRow[] | null>(null)
  const [saldoTo, setSaldoTo] = useState<SaldoRow[]>([])
  const [g, setG] = useState('')
  const [q, setQ] = useState<Record<number, number>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // daftar line (akun operator)
  useEffect(() => {
    api<{ rows: Line[] }>('/leader/lines')
      .then((res) => {
        setLines(res.rows)
        setFrom((f) => f || res.rows[0]?.username || '')
        setTo((t) => t || res.rows[1]?.username || '')
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Gagal mengambil daftar line'))
  }, [])

  const loadSaldo = useCallback(async () => {
    if (!from) return
    try {
      const [a, b] = await Promise.all([
        api<{ rows: SaldoRow[] }>(`/leader/saldo?line=${encodeURIComponent(from)}`),
        to ? api<{ rows: SaldoRow[] }>(`/leader/saldo?line=${encodeURIComponent(to)}`) : Promise.resolve({ rows: [] }),
      ])
      setSaldoFrom(a.rows)
      setSaldoTo(b.rows)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengambil saldo WIP')
    }
  }, [from, to])

  useEffect(() => {
    const t = window.setTimeout(loadSaldo, 0)
    return () => window.clearTimeout(t)
  }, [loadSaldo])

  // pilihan PO · WS · color dari saldo line asal (yang masih ada saldonya)
  const avail = (saldoFrom ?? []).filter((r) => r.saldo > 0)
  const groups = [...new Map(avail.map((r) => [groupKey(r), r])).values()]
  const gSel = groups.some((r) => groupKey(r) === g) ? g : groups[0] ? groupKey(groups[0]) : ''
  const rows = avail.filter((r) => groupKey(r) === gSel).sort((a, b) => sortSizes(a.size, b.size))
  const pager = usePager(rows)

  const seg = (
    <FilterSegment
      value={view}
      onChange={setView}
      options={[
        { key: 'form', label: 'Transfer' },
        { key: 'hist', label: 'Riwayat', count: todayCount ?? undefined },
      ]}
    />
  )
  if (view === 'hist')
    return (
      <>
        <div className="shrink-0">{seg}</div>
        <TransferHistory />
      </>
    )

  const head = rows[0]
  const toSaldo = (d: number) => sum(saldoTo.filter((r) => r.so_det_id === d), (r) => r.saldo)
  const tot = sum(rows, (r) => q[r.so_det_id] ?? 0)
  const lineOpts = (lines ?? []).map((l) => ({ value: l.username, label: lineName(l.username) }))

  async function submit() {
    setSaving(true)
    try {
      const res = await api<{ transferred: number }>('/leader/transfer', {
        method: 'POST',
        body: {
          from_line: from,
          to_line: to,
          items: rows.filter((r) => (q[r.so_det_id] ?? 0) > 0).map((r) => ({ ppic_master_so_id: r.ppic_master_so_id, so_det_id: r.so_det_id, qty: q[r.so_det_id] })),
        },
      })
      setQ({})
      toast(`⇄ Transfer WIP ${res.transferred} pcs ${head?.color ?? ''} ${lineName(from)} → ${lineName(to)}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal transfer', true)
    } finally {
      setSaving(false)
      onChanged()
      void loadSaldo()
    }
  }

  return (
    <>
      <div className="shrink-0">{seg}</div>
      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      <div className="grid shrink-0 grid-cols-1 items-end gap-2.5 sm:grid-cols-[1fr_28px_1fr_1.4fr]">
        <div>
          <Label>Dari line (saldo keluar)</Label>
          <SearchSelect
            value={from}
            onChange={(v) => {
              setFrom(v)
              if (v === to) setTo(from)
              setQ({})
              setSaldoFrom(null)
              pager.reset()
            }}
            searchPlaceholder="Cari line…"
            options={lineOpts}
          />
        </div>
        <div className="hidden h-[34px] place-items-center text-lg text-mute sm:grid">→</div>
        <div>
          <Label>Ke line (saldo masuk)</Label>
          <SearchSelect value={to} onChange={setTo} searchPlaceholder="Cari line…" options={lineOpts.filter((o) => o.value !== from)} />
        </div>
        <div>
          <Label>PO · worksheet · color</Label>
          <SearchSelect
            value={gSel}
            onChange={(v) => {
              setG(v)
              setQ({})
              pager.reset()
            }}
            placeholder={saldoFrom ? 'Tidak ada saldo' : 'Memuat…'}
            searchPlaceholder="Cari PO, WS, color…"
            options={groups.map((r) => ({
              value: groupKey(r),
              label: `${r.po} · ${r.ws} · ${r.color} (${fmt(sum(avail.filter((x) => groupKey(x) === groupKey(r)), (x) => x.saldo))})`,
            }))}
          />
        </div>
      </div>

      <Scroll fit>
        <table className="tbl">
          <thead>
            <tr>
              <th>Size</th>
              <th className="r">Saldo {lineName(from)}</th>
              <th className="r">Saldo {to ? lineName(to) : '-'}</th>
              <th className="text-center!">Qty transfer</th>
              <th>Setelah transfer</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map((r) => {
              const a = r.saldo
              const b = toSaldo(r.so_det_id)
              const n = Math.min(q[r.so_det_id] ?? 0, a)
              return (
                <tr key={r.so_det_id}>
                  <td>
                    <b>{r.size}</b>
                  </td>
                  <td className="r num">{fmt(a)}</td>
                  <td className="r num">{fmt(b)}</td>
                  <td className="text-center">
                    <Stepper value={n} max={a} onChange={(v) => setQ((o) => ({ ...o, [r.so_det_id]: v }))} />
                  </td>
                  <td className="num text-xs whitespace-nowrap">
                    {n ? (
                      <>
                        {lineName(from)} <span className="text-bad">{fmt(a - n)}</span> · {lineName(to)} <span className="text-ok">{fmt(b + n)}</span>
                      </>
                    ) : (
                      <span className="text-mute">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
            {saldoFrom && !rows.length && <Empty colSpan={5}>{lineName(from)} belum punya saldo WIP</Empty>}
            {!saldoFrom && <LoadingRow colSpan={5} />}
          </tbody>
        </table>
      </Scroll>

      <Foot
        hint={!(tot && head)}
        info={
          tot && head ? (
            <>
              <b className="text-ink">{tot} pcs</b> {head.color} (WS {head.ws}) pindah dari <b className="text-ink">{lineName(from)}</b> ke <b className="text-ink">{lineName(to)}</b>.
            </>
          ) : (
            'Isi qty per size yang mau dipindah.'
          )
        }
      >
        {pager.bar}
        <button type="button" className="btn btn-pri whitespace-nowrap" disabled={!tot || !to || saving} onClick={submit}>
          {saving ? 'Menyimpan…' : `⇄ Transfer ${tot || ''} pcs`}
        </button>
      </Foot>
    </>
  )
}

/** Riwayat transfer WIP (data asli). */
function TransferHistory() {
  const [q, setQ] = useState('')
  const today = useToday()
  const [from, setFrom] = useState(() => ymd(startOfToday() - 9 * DAY_MS))
  const [to, setTo] = useState(() => ymd(startOfToday()))
  const [rows, setRows] = useState<HistRow[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api<{ rows: HistRow[] }>(`/leader/transfer/history?from=${from}&to=${to}`)
      .then((res) => live && (setRows(res.rows), setError('')))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil riwayat'))
    return () => {
      live = false
    }
  }, [from, to])

  const qq = q.trim().toLowerCase()
  const xs = (rows ?? []).filter((x) => matchText(qq, [lineName(x.from_line), lineName(x.to_line), x.po, x.ws, x.style, x.color, x.size]))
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
              <th>Dari → ke line</th>
              <th>PO · WS · color · style</th>
              <th>Size</th>
              <th className="r">Qty</th>
              <th>Oleh</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map((x, i) => (
              <tr key={x.at + x.from_line + x.to_line + x.size + i}>
                <td>
                  <DateTime t={x.at} />
                </td>
                <td className="whitespace-nowrap">
                  <LinePill u={x.from_line} /> <span className="text-mute">→</span> <LinePill u={x.to_line} />
                </td>
                <td>
                  <ItemBlock r={x} />
                </td>
                <td>
                  <b>{x.size}</b>
                </td>
                <td className="r num">
                  <b>{x.qty}</b>
                </td>
                <td className="whitespace-nowrap text-ink2">{x.by}</td>
              </tr>
            ))}
            {rows && !xs.length && <Empty colSpan={6}>Belum ada riwayat</Empty>}
            {!rows && <LoadingRow colSpan={6} />}
          </tbody>
        </table>
      </Scroll>
      <Foot
        info={
          <>
            <b className="text-ink">
              {xs.length} transfer · {sum(xs, (x) => x.qty)} pcs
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
