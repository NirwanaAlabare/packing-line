import { useState, type CSSProperties } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import FilterSegment from '../../../components/ui/FilterSegment'
import Formula from '../../../components/ui/FormulaNote'
import Modal from '../../../components/ui/Modal'
import SearchInput from '../../../components/ui/SearchInput'
import SearchSelect from '../../../components/ui/SearchSelect'
import { fmt, sum } from '../../../lib/format'
import { linePLs, PLM, sal, salLine, salWS, W, WSM } from '../../../store/packingStore'

type Status = 'all' | 'ok' | 'zero'
type Props = { line: string; onClose: () => void; onDetail: (w: string) => void }

/** Saldo WIP line per PO → WS → size. */
export default function WipModal({ line, onClose, onDetail }: Props) {
  const [q, setQ] = useState('')
  const [po, setPo] = useState('')
  const [st, setSt] = useState<Status>('all')

  // WS / PO yang saldonya sudah 0 tidak ditampilkan (PO-nya tetap ada di daftar kiri kalau hari ini ada output)
  const hasSaldo = (w: string) => !!W[line][w] && salWS(line, w) > 0
  const pls = linePLs(line).filter((pl) => PLM[pl].ws.some(hasSaldo))
  const nws = Object.keys(W[line]).filter(hasSaldo).length
  const qq = q.trim().toLowerCase()

  const hasZero = (w: string) => WSM[w].sz.some((s) => sal(line, w, s) <= 0)
  const okSt = (k: Status, w: string) => k === 'all' || (k === 'zero' ? hasZero(w) : salWS(line, w) > 0 && !hasZero(w))
  const base = pls
    .filter((pl) => !po || pl === po)
    .flatMap((pl) =>
      PLM[pl].ws
        .filter((w) => {
          const p = PLM[pl]
          const x = WSM[w]
          return hasSaldo(w) && (!qq || [p.po, p.dest, x.ws, x.sc, x.style, x.color].some((t) => String(t).toLowerCase().includes(qq)))
        })
        .map((w) => [pl, w] as const),
    )
  const cnt = (k: Status) => base.filter(([, w]) => okSt(k, w)).length

  const groups: Record<string, string[]> = {}
  base.filter(([, w]) => okSt(st, w)).forEach(([pl, w]) => (groups[pl] = groups[pl] || []).push(w))
  const allWs = Object.values(groups).flat()
  const tot = sum(allWs, (w) => salWS(line, w))

  return (
    <Modal title="Saldo WIP" subtitle={`${line} · ${pls.length} PO · ${nws} worksheet · total ${fmt(salLine(line))} pcs`} width={900} onClose={onClose}>
      <Formula>Saldo = WIP diterima − input + undo − transfer keluar + transfer masuk ± switch PO · ketuk baris WS untuk rincian</Formula>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Cari PO, WS, style, color, destinasi…" className="h-[34px] min-w-[200px] flex-1" inputClassName="w-full" />
        <SearchSelect
          value={po}
          onChange={setPo}
          className="w-[200px]"
          searchPlaceholder="Cari PO…"
          options={[{ value: '', label: 'Semua PO' }, ...pls.map((pl) => ({ value: pl, label: PLM[pl].po }))]}
        />
        <FilterSegment
          value={st}
          onChange={setSt}
          options={[
            { key: 'all', label: 'Semua WS', count: cnt('all') },
            { key: 'ok', label: 'Saldo aman', count: cnt('ok') },
            { key: 'zero', label: 'Ada size habis', count: cnt('zero') },
          ]}
        />
      </div>

      {Object.keys(groups).length > 0 && (
        <div className="mb-2 text-xs text-ink2">
          Menampilkan <b>{Object.keys(groups).length} PO</b> · <b>{allWs.length} WS</b> · saldo <b className="num text-warn">{fmt(tot)} pcs</b>
        </div>
      )}

      {Object.entries(groups).map(([pl, ws]) => {
        const p = PLM[pl]
        return (
          <div key={pl} className="mb-2.5 overflow-hidden rounded-xl border border-l-4 border-line border-l-(--pc)" style={{ '--pc': p.dot } as CSSProperties}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-soft px-3 py-2 text-xs text-ink2">
              <b className="text-sm text-ink">PO {p.po}</b>
              <span>✈ {p.dest}</span>
              <span>{ws.length} WS</span>
              <span className="ml-auto">
                Saldo <b className="num text-[15px] text-warn">{fmt(sum(ws, (w) => salWS(line, w)))}</b> pcs
              </span>
            </div>
            <table className="wtb clickable">
              <colgroup>
                <col style={{ width: 230 }} />
                {p.sz.map((s) => (
                  <col key={s} />
                ))}
                <col style={{ width: 72 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>WS · style · color</th>
                  {p.sz.map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {ws.map((w) => {
                  const x = WSM[w]
                  return (
                    <tr key={w} onClick={() => onDetail(w)}>
                      <td>
                        <div className="flex items-center gap-2">
                          <ColorDot color={x.hex} size={10} />
                          <div>
                            <b className="block text-[13px]">{x.color}</b>
                            <small className="block text-[10.5px] leading-snug text-mute">
                              WS {x.ws} · {x.sc}
                            </small>
                            <small className="block text-[10.5px] leading-snug text-mute">{x.style}</small>
                          </div>
                        </div>
                      </td>
                      {p.sz.map((s) => {
                        const v = sal(line, w, s)
                        return (
                          <td key={s} className={`num ${v <= 0 ? 'z' : ''}`}>
                            {fmt(v)}
                          </td>
                        )
                      })}
                      <td className="num t">{fmt(salWS(line, w))}</td>
                    </tr>
                  )
                })}
                {ws.length > 1 && (
                  <tr className="sub">
                    <td>Total PO</td>
                    {p.sz.map((s) => (
                      <td key={s} className="num">
                        {fmt(sum(ws, (w) => sal(line, w, s)))}
                      </td>
                    ))}
                    <td className="num t">{fmt(sum(ws, (w) => salWS(line, w)))}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )
      })}
      {!Object.keys(groups).length && <div className="p-[30px] text-center text-mute">Tidak ada WS yang cocok</div>}
    </Modal>
  )
}
