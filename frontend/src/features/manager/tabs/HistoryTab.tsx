import { useEffect, useState } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import ExportButton from '../../../components/ui/ExportButton'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { api } from '../../../lib/api'
import { cn, dm, fmt, hm, sum } from '../../../lib/format'
import { colorHex } from '../../../store/packingStore'
import { ItemBlock, LinePill } from '../../leader/apiUi'
import { lineName, matchText, type Item } from '../../leader/apiTypes'
import { DAY_MS, fromYmd, startOfToday, useToday, ymd } from '../../../lib/date'
import { DateRange, DateTime, Empty, LoadingRow, Foot, Scroll } from '../../leader/ui'
import { usePager } from '../../leader/usePager'

type TxType = 'rcv' | 'scan' | 'undo' | 'switch' | 'swpo'
type Row = Item & { type: TxType; at: number; line: string; to_line?: string; no_carton: number | null; to?: Item; qty: number; undone_at: number | null }

const TYPN: Record<TxType, string> = { rcv: 'WIP masuk', scan: 'Input', undo: 'Undo', switch: 'Transfer WIP', swpo: 'Switch PO' }
const TYPC: Record<TxType, [string, string]> = {
  rcv: ['#e6f5ef', '#2f9e84'],
  scan: ['#eef0fd', '#5b6be0'],
  undo: ['#fde4e4', '#c94a4a'],
  switch: ['#f1ebfd', '#7a5fd0'],
  swpo: ['#e4f3fb', '#2f86b5'],
}

const TypePill = ({ t }: { t: TxType }) => (
  <span className="pill font-semibold whitespace-nowrap" style={{ background: TYPC[t][0], color: TYPC[t][1] }}>
    {TYPN[t]}
  </span>
)

/**
 * Tab Data & riwayat (data asli): semua transaksi WIP masuk (output rfts), input, undo, transfer WIP, switch PO + export CSV.
 * WIP masuk & input dikelompokkan per menit (1 baris = beberapa pcs).
 */
export default function HistoryTab() {
  const today = useToday()
  const [from, setFrom] = useState(() => ymd(startOfToday()))
  const [to, setTo] = useState(() => ymd(startOfToday()))
  const [type, setType] = useState('')
  const [line, setLine] = useState('')
  const [po, setPo] = useState('')
  const [q, setQ] = useState('')
  const [data, setData] = useState<{ key: string; rows: Row[] } | null>(null)
  const [error, setError] = useState('')
  const [lineList, setLineList] = useState<string[]>([])
  // pilihan PO diambil dari data tanpa filter PO, supaya tidak menyusut setelah 1 PO dipilih
  const [poList, setPoList] = useState<{ key: string; list: string[] }>({ key: '', list: [] })
  const key = `${from}~${to}~${line}~${po}~${type}`
  const poKey = `${from}~${to}~${line}~${type}`

  // daftar semua line (sekali)
  useEffect(() => {
    api<{ rows: { username: string }[] }>('/report/lines')
      .then((res) => setLineList(res.rows.map((r) => r.username)))
      .catch(() => {})
  }, [])

  // filter tanggal, jenis, line & PO dijalankan di server (semua baris, tanpa batas).
  // Diperbarui tiap 10 detik kalau hanya hari ini; rentang beberapa hari tiap 1 menit (datanya bisa puluhan ribu baris).
  useEffect(() => {
    let live = true
    const k = `${from}~${to}~${line}~${po}~${type}`
    const qs = new URLSearchParams({ from, to, line, po, type })
    const load = () =>
      api<{ rows: Row[] }>(`/report/history?${qs}`)
        .then((res) => {
          if (!live) return
          setData({ key: k, rows: res.rows })
          if (!po) setPoList({ key: `${from}~${to}~${line}~${type}`, list: [...new Set(res.rows.flatMap((x) => [x.po, x.to?.po ?? '']).filter(Boolean))].sort() })
          setError('')
        })
        .catch((e) => live && setError(e instanceof Error ? e.message : 'Gagal mengambil riwayat'))
    void load()
    const id = window.setInterval(load, from === to ? 10_000 : 60_000)
    return () => {
      live = false
      window.clearInterval(id)
    }
  }, [from, to, line, po, type])

  const all = data?.key === key ? data.rows : null
  const qq = q.trim().toLowerCase()
  const xs = (all ?? []).filter((x) =>
    matchText(qq, [x.po, x.ws, x.style, x.color, x.size, x.no_carton ? '#' + x.no_carton : '', lineName(x.line), x.to_line ? lineName(x.to_line) : '', x.to?.po ?? '', x.to?.ws ?? '']),
  )
  const pager = usePager(xs)
  const reset = () => pager.reset()
  const cnt = (t: TxType) => sum(xs.filter((x) => x.type === t), (x) => x.qty)
  const lines = [...new Set([...lineList, ...(all ?? []).flatMap((x) => [x.line, x.to_line ?? '']), line].filter(Boolean))].sort()
  const pos = [...new Set([...(poList.key === poKey ? poList.list : (all ?? []).flatMap((x) => [x.po, x.to?.po ?? ''])), po].filter(Boolean))].sort()
  const quick = (f: number) => {
    setFrom(ymd(f))
    setTo(ymd(today))
    reset()
  }

  // file Excel dibuat di server dengan filter yang sama dengan tabel
  const exportPath = `/report/history/export?${new URLSearchParams({ from, to, line, po, type, q: q.trim() })}`

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <DateRange
          from={from}
          to={to}
          min="2020-01-01"
          max={ymd(today)}
          onChange={(f, t) => {
            setFrom(f)
            setTo(t)
            reset()
          }}
        />
        <div className="flex rounded-[10px] border border-line bg-soft p-0.5">
          {(
            [
              ['Hari ini', today],
              ['7 hari', today - 6 * DAY_MS],
              ['Bulan ini', new Date(today).setDate(1)],
            ] as const
          ).map(([l, f]) => (
            <button key={l} type="button" className="rounded-lg px-[11px] py-[5px] text-xs font-semibold text-ink2" onClick={() => quick(f)}>
              {l}
            </button>
          ))}
        </div>
        <SearchSelect
          value={type}
          onChange={(v) => (setType(v), reset())}
          className="w-[140px]"
          searchPlaceholder="Cari jenis…"
          options={[{ value: '', label: 'Semua jenis' }, ...Object.entries(TYPN).map(([v, l]) => ({ value: v, label: l }))]}
        />
        <SearchSelect
          value={line}
          onChange={(v) => (setLine(v), reset())}
          className="w-[130px]"
          searchPlaceholder="Cari line…"
          options={[{ value: '', label: 'Semua line' }, ...lines.map((l) => ({ value: l, label: lineName(l) }))]}
        />
        <SearchSelect
          value={po}
          onChange={(v) => (setPo(v), reset())}
          className="w-[150px]"
          searchPlaceholder="Cari PO…"
          options={[{ value: '', label: 'Semua PO' }, ...pos.map((p) => ({ value: p, label: p }))]}
        />
        <SearchInput
          value={q}
          onChange={(v) => (setQ(v), reset())}
          placeholder="Cari PO, WS, style, color, karton…"
          className="h-[34px] min-w-[150px] flex-1"
          inputClassName="w-full"
        />
        <ExportButton loading={!all && !error} disabled={!xs.length} path={exportPath} name={`riwayat_packing_${from}_sd_${to}.xlsx`} />
      </div>
      {error && <div className="shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">{error}</div>}

      <Scroll>
        <table className="tbl">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Jenis</th>
              <th>Line</th>
              <th>PO · WS · color · style</th>
              <th>Karton / ke</th>
              <th>Size</th>
              <th className="r">Qty</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {pager.rows.map((x, i) => (
              <tr key={`${x.type}~${x.at}~${x.line}~${x.po}~${x.size}~${x.no_carton}~${i}`} className={cn(x.undone_at != null && 'opacity-55 [&_td]:line-through')}>
                <td>
                  <DateTime t={x.at} />
                </td>
                <td>
                  <TypePill t={x.type} />
                </td>
                <td className="whitespace-nowrap">
                  <LinePill u={x.line} />
                  {x.type === 'switch' && x.to_line && (
                    <>
                      {' '}
                      <span className="text-mute">→</span> <LinePill u={x.to_line} />
                    </>
                  )}
                </td>
                <td>
                  <ItemBlock r={x} />
                </td>
                <td>
                  {x.type === 'swpo' && x.to ? (
                    <>
                      <span className="text-mute">→</span> <b>PO {x.to.po}</b>
                      <small className="flex items-center gap-1 whitespace-nowrap text-mute">
                        <ColorDot color={colorHex(x.to.color)} size={7} /> WS {x.to.ws} · {x.to.color}
                      </small>
                    </>
                  ) : x.no_carton != null ? (
                    <b>#{x.no_carton}</b>
                  ) : (
                    <span className="text-mute">—</span>
                  )}
                </td>
                <td>
                  <b>{x.size}</b>
                </td>
                <td className={cn('r num font-bold', x.type === 'undo' && 'text-bad')}>
                  {x.type === 'undo' ? '−' : ''}
                  {fmt(x.qty)}
                </td>
                <td className="text-[11.5px] whitespace-nowrap text-mute">{x.undone_at != null ? `di-undo ${dm(x.undone_at)} ${hm(x.undone_at)}` : ''}</td>
              </tr>
            ))}
            {all && !xs.length && <Empty colSpan={8}>Tidak ada transaksi</Empty>}
            {!all && !error && <LoadingRow colSpan={8} />}
          </tbody>
        </table>
      </Scroll>
      <Foot
        info={
          <>
            <b className="text-ink">{fmt(xs.length)} baris</b> · WIP masuk {fmt(cnt('rcv'))} · Input {fmt(cnt('scan'))} · Undo {fmt(cnt('undo'))} · Transfer {fmt(cnt('switch'))} ·
            Switch {fmt(cnt('swpo'))} pcs · {dm(fromYmd(from))}–{dm(fromYmd(to))}
          </>
        }
      >
        {pager.bar}
      </Foot>
    </>
  )
}
