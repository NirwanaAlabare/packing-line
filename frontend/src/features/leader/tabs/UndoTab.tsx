import { useCallback, useEffect, useState } from 'react'
import FilterSegment from '../../../components/ui/FilterSegment'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { cn, dm, hm, sum } from '../../../lib/format'
import { ColorStyle, LinePill, PoWs } from '../apiUi'
import { lineName, matchText, type Item } from '../apiTypes'
import { DAY_MS, fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { DateRange, DateTime, Empty, LoadingRow, Foot, Scroll, Stepper } from '../ui'
import { usePager } from '../usePager'

type InputRow = Item & { line: string; packing_list_id: number; no_carton: number; qty: number; last: number }
type UndoRow = Item & { at: number; line: string; packing_list_id: number; no_carton: number; qty: number; input_at: number; by: string }

const REFRESH_MS = 10_000
const keyOf = (r: { line: string; packing_list_id: number }) => r.line + '~' + r.packing_list_id
const matchQ = (r: InputRow | UndoRow, qq: string) => matchText(qq, [r.po, r.ws, r.style, r.color, r.size, '#' + r.no_carton, r.no_carton, lineName(r.line)])

type Props = {
  toast: (msg: string, bad?: boolean) => void
  /** Dipanggil setelah data berubah (perbarui badge tab). */
  onChanged: () => void
}

/** Tab Undo (data asli): batalkan input operator per line · karton · size (boleh sebagian) + riwayat undo. */
export default function UndoTab({ toast, onChanged }: Props) {
  const [view, setView] = useState<'scan' | 'hist'>('scan')
  const [q, setQ] = useState('')
  const [line, setLine] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const today = useToday()
  const [from, setFrom] = useState(() => ymd(startOfToday() - 9 * DAY_MS))
  const [to, setTo] = useState(() => ymd(startOfToday()))

  const [inputs, setInputs] = useState<InputRow[] | null>(null)
  const [hist, setHist] = useState<UndoRow[] | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadInputs = useCallback(async () => {
    try {
      const res = await api<{ rows: InputRow[] }>('/leader/undo/inputs')
      setInputs(res.rows)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengambil data')
    }
  }, [])

  const loadHist = useCallback(async () => {
    try {
      const res = await api<{ rows: UndoRow[] }>(`/leader/undo/history?from=${from}&to=${to}`)
      setHist(res.rows)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengambil riwayat')
    }
  }, [from, to])

  // daftar input: muat + refresh tiap 10 detik
  useEffect(() => {
    const first = window.setTimeout(loadInputs, 0)
    const id = window.setInterval(loadInputs, REFRESH_MS)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [loadInputs])

  // riwayat: muat saat dibuka / tanggal berubah
  useEffect(() => {
    if (view !== 'hist') return
    const t = window.setTimeout(loadHist, 0)
    return () => window.clearTimeout(t)
  }, [view, loadHist])

  const qq = q.trim().toLowerCase()
  const rows = (inputs ?? []).filter((r) => (!line || r.line === line) && matchQ(r, qq))
  const undos = (hist ?? []).filter((r) => (!line || r.line === line) && matchQ(r, qq))
  const pager = usePager(undos)
  const inPager = usePager(rows)
  const resetPages = () => (pager.reset(), inPager.reset())
  const lines = [...new Set([...(inputs ?? []), ...(hist ?? [])].map((r) => r.line))].sort()

  const sel = rows.filter((r) => (qty[keyOf(r)] ?? 0) > 0)
  const selQ = sum(sel, (r) => qty[keyOf(r)])

  async function doUndo() {
    setSaving(true)
    try {
      const res = await api<{ undone: number }>('/leader/undo', {
        method: 'POST',
        body: { items: sel.map((r) => ({ line: r.line, packing_list_id: r.packing_list_id, qty: Math.min(qty[keyOf(r)], r.qty) })) },
      })
      setQty({})
      toast(`↶ ${res.undone} pcs di-undo`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal undo', true)
    } finally {
      setSaving(false)
      onChanged()
      void loadInputs()
      if (hist) void loadHist()
    }
  }

  const loading = view === 'scan' ? !inputs : !hist

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <FilterSegment
          value={view}
          onChange={(v) => {
            setView(v)
            setQty({})
          }}
          options={[
            { key: 'scan', label: 'Input per karton', count: rows.length },
            { key: 'hist', label: 'Riwayat undo', count: hist ? undos.length : undefined },
          ]}
        />
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v)
            resetPages()
          }}
          placeholder="Cari PO, WS, style, color, karton…"
          className="h-[34px] min-w-[180px] flex-1"
          inputClassName="w-full"
        />
        <SearchSelect
          value={line}
          onChange={(v) => {
            setLine(v)
            setQty({})
            resetPages()
          }}
          className="w-[150px]"
          searchPlaceholder="Cari line…"
          options={[{ value: '', label: 'Semua line' }, ...lines.map((l) => ({ value: l, label: lineName(l) }))]}
        />
        {view === 'hist' && (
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
        )}
      </div>

      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      {view === 'hist' ? (
        <>
          <Scroll fit>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Waktu undo</th>
                  <th>Line</th>
                  <th>PO · WS</th>
                  <th>Color · style</th>
                  <th>Karton</th>
                  <th>Size</th>
                  <th className="r">Qty</th>
                  <th>Input sejak</th>
                  <th>Oleh</th>
                </tr>
              </thead>
              <tbody>
                {pager.rows.map((r) => (
                  <tr key={r.at + keyOf(r) + r.by}>
                    <td>
                      <DateTime t={r.at} />
                    </td>
                    <td>
                      <LinePill u={r.line} />
                    </td>
                    <td>
                      <PoWs r={r} />
                    </td>
                    <td>
                      <ColorStyle r={r} />
                    </td>
                    <td>#{r.no_carton}</td>
                    <td>
                      <b>{r.size}</b>
                    </td>
                    <td className="r num text-bad">−{r.qty}</td>
                    <td className="num whitespace-nowrap text-mute">{r.input_at ? `${dm(r.input_at)} ${hm(r.input_at)}` : '-'}</td>
                    <td className="whitespace-nowrap text-ink2">{r.by}</td>
                  </tr>
                ))}
                {!loading && !undos.length && <Empty colSpan={9}>Belum ada undo</Empty>}
                {loading && <LoadingRow colSpan={9} />}
              </tbody>
            </table>
          </Scroll>
          <Foot
            info={
              <>
                <b className="text-ink">
                  {undos.length} undo · {sum(undos, (x) => x.qty)} pcs
                </b>
                {line ? ' · ' + lineName(line) : ' · semua line'} · {dm(fromYmd(from))}–{dm(fromYmd(to))}
              </>
            }
          >
            {pager.bar}
          </Foot>
        </>
      ) : (
        <>
          <Scroll fit>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Line</th>
                  <th>PO · WS</th>
                  <th>Color · style</th>
                  <th>Karton</th>
                  <th>Size</th>
                  <th className="r">Qty diinput</th>
                  <th className="text-center!">Qty undo</th>
                  <th>Terakhir</th>
                </tr>
              </thead>
              <tbody>
                {inPager.rows.map((r) => {
                  const k = keyOf(r)
                  const v = qty[k] ?? 0
                  return (
                    <tr key={k} className={cn(v > 0 && 'bg-[#f6f7fe]')}>
                      <td>
                        <LinePill u={r.line} />
                      </td>
                      <td>
                        <PoWs r={r} />
                      </td>
                      <td>
                        <ColorStyle r={r} />
                      </td>
                      <td>
                        <b>#{r.no_carton}</b>
                      </td>
                      <td>
                        <b>{r.size}</b>
                      </td>
                      <td className="r num">
                        <b>{r.qty}</b>
                      </td>
                      <td className="text-center">
                        <Stepper value={Math.min(v, r.qty)} max={r.qty} onChange={(n) => setQty((o) => ({ ...o, [k]: n }))} />
                      </td>
                      <td>
                        <DateTime t={r.last} />
                      </td>
                    </tr>
                  )
                })}
                {!loading && !rows.length && <Empty colSpan={8}>Tidak ada input yang cocok</Empty>}
                {loading && <LoadingRow colSpan={8} />}
              </tbody>
            </table>
          </Scroll>
          <Foot
            hint={!selQ}
            info={
              selQ ? (
                <>
                  <b className="text-ink">
                    {sel.length} baris · {selQ} pcs
                  </b>{' '}
                  akan di-undo dari karton. Saldo WIP line terkait bertambah.
                </>
              ) : (
                'Isi qty undo per karton · size (boleh sebagian).'
              )
            }
          >
            {inPager.bar}
            <button type="button" className="btn btn-bad whitespace-nowrap" disabled={!selQ || saving} onClick={doUndo}>
              {saving ? 'Menyimpan…' : `↶ Undo ${selQ || ''} pcs`}
            </button>
          </Foot>
        </>
      )}
    </>
  )
}
