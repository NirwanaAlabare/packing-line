import ColorDot from '../../../components/ui/ColorDot'
import Modal from '../../../components/ui/Modal'
import ProgressBar from '../../../components/ui/ProgressBar'
import { fmt, pct } from '../../../lib/format'
import { linePLs, need, nfull, packed, PLM, sal, salPL, salWS, WSM } from '../../../store/packingStore'

type Props = { line: string; pl: string; onClose: () => void; onPick: (pl: string) => void }

/** Progress PO terpilih (order vs packing vs WIP) + daftar semua PO di line. */
export default function ProgressModal({ line, pl, onClose, onPick }: Props) {
  const p = PLM[pl]
  const pk = packed(pl)
  const pls = linePLs(line)

  return (
    <Modal title="Progress PO" subtitle={`${line} · PO dipilih di atas, semua PO di bawah`} width={840} onClose={onClose}>
      <div className="mb-1.5 flex items-center justify-between">
        <div>
          <b>PO {p.po}</b>{' '}
          <span className="text-mute">
            {p.buyer} · {p.id} · {nfull(pl)}/{p.n} karton full
          </span>
        </div>
        <b className="text-[17px] text-pri">{pct(pk, p.tot)}%</b>
      </div>
      <ProgressBar value={pct(pk, p.tot)} color={p.dot} height={9} className="mb-2.5" />

      {p.ws.map((w) => {
        const x = WSM[w]
        const a = packed(pl, w)
        const o = need(pl, w)
        return (
          <div key={w}>
            <div className="mt-2 mb-1 flex items-center justify-between">
              <span>
                <ColorDot color={x.hex} /> <b>WS {x.ws}</b>{' '}
                <span className="text-mute">
                  {x.sc} {x.style} · {x.color}
                </span>
              </span>
              <b className="num">
                {fmt(a)} / {fmt(o)} · {pct(a, o)}%
              </b>
            </div>
            <table className="tbl mx">
              <thead>
                <tr>
                  <th></th>
                  {p.sz.map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Order</td>
                  {p.sz.map((s) => (
                    <td key={s} className="num">
                      {fmt(need(pl, w, s))}
                    </td>
                  ))}
                  <td className="num">
                    <b>{fmt(o)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Sudah packing</td>
                  {p.sz.map((s) => (
                    <td key={s} className="num">
                      {fmt(packed(pl, w, s))}
                    </td>
                  ))}
                  <td className="num">
                    <b>{fmt(a)}</b>
                  </td>
                </tr>
                <tr>
                  <td>Sisa</td>
                  {p.sz.map((s) => (
                    <td key={s} className="num">
                      {fmt(need(pl, w, s) - packed(pl, w, s))}
                    </td>
                  ))}
                  <td className="num">
                    <b>{fmt(o - a)}</b>
                  </td>
                </tr>
                <tr>
                  <td>WIP {line}</td>
                  {p.sz.map((s) => (
                    <td key={s} className="num text-warn">
                      {fmt(sal(line, w, s))}
                    </td>
                  ))}
                  <td className="num">
                    <b>{fmt(salWS(line, w))}</b>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )
      })}

      <div className="ttl mt-4 mb-1.5">Semua PO di {line} (ketuk untuk pilih)</div>
      <table className="tbl">
        <thead>
          <tr>
            <th>PO</th>
            <th>Worksheet</th>
            <th className="w-[32%]">Progress</th>
            <th className="r">Karton full</th>
            <th className="r">Saldo {line}</th>
          </tr>
        </thead>
        <tbody>
          {pls.map((id) => {
            const q = PLM[id]
            const a = pct(packed(id), q.tot)
            return (
              <tr key={id} className="cursor-pointer hover:bg-[#fafbfd]" onClick={() => onPick(id)}>
                <td>
                  <b>{q.po}</b>
                </td>
                <td>
                  {/* cukup nama WS, color yang sama WS-nya digabung */}
                  {[...new Set(q.ws.map((w) => WSM[w].ws))].map((ws) => (
                    <span key={ws} className="mr-3 inline-block">
                      {ws}
                    </span>
                  ))}
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <ProgressBar value={a} color={q.dot} className="flex-1" />
                    <span className="num">{a}%</span>
                  </div>
                </td>
                <td className="r num">
                  {nfull(id)}/{q.n}
                </td>
                <td className="r num">{fmt(salPL(line, id))}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Modal>
  )
}
