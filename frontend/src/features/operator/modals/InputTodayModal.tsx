import { useState } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import FilterSegment from '../../../components/ui/FilterSegment'
import Modal from '../../../components/ui/Modal'
import ProgressBar from '../../../components/ui/ProgressBar'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { fmt, hm, pct, sum } from '../../../lib/format'
import { cartonIndex, cfull, csum, ctot, PLM, todayStart, TX, WSM } from '../../../store/packingStore'
import { opStats, splitKey } from '../selectors'
import { usePager } from '../../leader/usePager'

type Status = 'all' | 'open' | 'full'
type Props = { line: string; onClose: () => void; onOpenCarton: (pl: string, i: number) => void }

/** Input line hari ini, per karton. */
export default function InputTodayModal({ line, onClose, onOpenCarton }: Props) {
  const [q, setQ] = useState('')
  const [st, setSt] = useState<Status>('all')
  const [po, setPo] = useState('')

  const stats = opStats(line)
  const undone = TX.filter((x) => x.type === 'scan' && x.line === line && x.t >= todayStart() && x.undone)
  const pos = [...new Set(stats.keys.map((k) => splitKey(k)[0]))]

  const all = stats.keys
    .map((kk) => {
      const [pl, iStr] = splitKey(kk)
      const idx = +iStr
      const p = PLM[pl]
      const c = p?.c[idx]
      const n = c?.n ?? 0
      const mine = stats.my.filter((x) => x.pl === pl && (x.ci ?? cartonIndex(pl, x.ctn ?? 0)) === idx)
      const g: Record<string, number> = {}
      mine.forEach((x) => {
        const key = x.w + '|' + x.size
        g[key] = (g[key] || 0) + x.qty
      })
      return { pl, p, c, n, idx, g, q: sum(mine, (x) => x.qty), last: Math.max(...mine.map((x) => x.t)), full: !!c && cfull(c) }
    })
    .filter((r) => r.c) // karton yang tidak ada lagi di packing list dilewati
    .sort((a, b) => b.last - a.last)

  const qq = q.trim().toLowerCase()
  const matchQ = (r: (typeof all)[number]) =>
    !qq ||
    [
      '#' + r.n,
      String(r.n),
      r.p.po,
      r.p.dest,
      ...Object.keys(r.g).flatMap((k) => {
        const [w, s] = splitKey(k)
        const x = WSM[w]
        return [x.ws, x.color, x.sc, x.style, s, x.color + ' ' + s]
      }),
    ].some((t) => {
      const v = String(t).toLowerCase()
      return v === qq || (qq.length > 1 && v.includes(qq)) || (/^\d+$/.test(qq) && String(t) === qq)
    })
  const byPoSt = (k: Status) => all.filter((r) => (!po || r.pl === po) && (k === 'all' || (k === 'full') === r.full))
  const rows = byPoSt(st).filter(matchQ)
  // 10 karton per halaman; ganti cari/PO/status -> kembali ke halaman 1
  const pager = usePager(rows, 10)
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    pager.reset()
  }

  const summary: [number | string, string, string?][] = [
    [fmt(stats.pcs), 'pcs diinput'],
    [stats.ctn, 'karton disentuh'],
    [stats.ctnFull, 'sudah full', 'text-ok'],
    [stats.ctn - stats.ctnFull, 'belum full', 'text-warn'],
    [stats.hr, 'pcs 1 jam terakhir'],
  ]
  if (undone.length) summary.push([sum(undone, (x) => x.qty), 'pcs di-undo leader', 'text-bad'])

  return (
    <Modal title={`Input ${line} hari ini`} subtitle={`Per karton: berapa pcs yang diinput ${line} ke tiap karton`} width={880} onClose={onClose}>
      <div className="mb-2.5 flex flex-wrap gap-2">
        {summary.map(([v, l, cls]) => (
          <div key={l} className="rounded-[10px] border border-line bg-soft px-3 py-1.5 text-[11px] text-mute">
            <b className={`num block text-base ${cls ?? 'text-ink'}`}>{v}</b>
            {l}
          </div>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Cari no karton, PO, WS, color, size…" className="h-[34px] min-w-[200px] flex-1" inputClassName="w-full" />
        <SearchSelect
          value={po}
          onChange={reset(setPo)}
          className="w-[200px]"
          searchPlaceholder="Cari PO…"
          options={[{ value: '', label: 'Semua PO' }, ...pos.map((pl) => ({ value: pl, label: PLM[pl].po }))]}
        />
        <FilterSegment
          value={st}
          onChange={reset(setSt)}
          options={[
            { key: 'all', label: 'Semua', count: byPoSt('all').length },
            { key: 'open', label: 'Belum full', count: byPoSt('open').length },
            { key: 'full', label: 'Full', count: byPoSt('full').length },
          ]}
        />
      </div>

      <table className="tbl">
        <thead>
          <tr>
            <th>Karton</th>
            <th>PO</th>
            <th>Diinput {line} (color · size · qty)</th>
            <th className="r whitespace-nowrap">{line}</th>
            <th>Isi karton</th>
            <th>Jam</th>
          </tr>
        </thead>
        <tbody>
          {pager.rows.map((r) => {
            const t = csum(r.c)
            const T = ctot(r.c)
            return (
              <tr key={r.pl + r.n} className="cursor-pointer hover:bg-[#fafbfd]" onClick={() => onOpenCarton(r.pl, r.idx)}>
                <td>
                  <b className="text-sm">#{r.n}</b>
                </td>
                <td className="whitespace-nowrap">
                  {r.p.po}
                  <small className="block text-mute">✈ {r.p.dest}</small>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(r.g).map(([k, v]) => {
                      const [w, s] = splitKey(k)
                      const x = WSM[w]
                      return (
                        <span key={k} className="pill px-2 py-0.5 text-ink" style={{ background: x.hex + '1c' }}>
                          <ColorDot color={x.hex} size={7} /> {x.color} <b>{s}</b> · <b className="num">{v}</b>
                        </span>
                      )
                    })}
                  </div>
                </td>
                <td className="r num">
                  <b className="text-[15px] text-pri">{r.q}</b>
                </td>
                <td className="min-w-[120px]">
                  <div className="flex justify-between text-[11.5px]">
                    <span className="num">
                      {t}/{T}
                    </span>
                    {r.full ? <span className="pill pill-ok">Full</span> : <span className="pill pill-warn">Belum</span>}
                  </div>
                  <ProgressBar value={pct(t, T)} height={5} color={r.full ? 'var(--color-ok)' : r.p.dot} className="mt-[3px]" />
                </td>
                <td className="num text-mute">{hm(r.last)}</td>
              </tr>
            )
          })}
          {!rows.length && (
            <tr>
              <td colSpan={6} className="p-[30px] text-center text-mute">
                Tidak ada karton yang cocok
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="mt-2 flex">{pager.bar}</div>
    </Modal>
  )
}
