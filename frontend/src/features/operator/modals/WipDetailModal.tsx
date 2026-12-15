import Modal from '../../../components/ui/Modal'
import { fmt } from '../../../lib/format'
import { sal, WSM, wv } from '../../../store/packingStore'
import Formula from '../../../components/ui/FormulaNote'

type Props = { line: string; w: string; onClose: () => void; onBack: () => void }

/** Rincian perhitungan saldo WIP 1 worksheet per size. */
export default function WipDetailModal({ line, w, onClose, onBack }: Props) {
  const x = WSM[w]
  return (
    <Modal title={`Rincian saldo · ${x.color}`} subtitle={`${line} · PO ${x.po} · WS ${x.ws} · ${x.sc} ${x.style}`} width={760} onClose={onClose}>
      <Formula>Saldo = WIP diterima − input + undo − transfer WIP keluar + transfer WIP masuk − switch PO keluar + switch PO masuk</Formula>
      <table className="tbl mx">
        <thead>
          <tr>
            <th>Size</th>
            <th>WIP diterima</th>
            <th>Input</th>
            <th>Undo</th>
            <th>Trf keluar</th>
            <th>Trf masuk</th>
            <th>Sw PO keluar</th>
            <th>Sw PO masuk</th>
            <th>Saldo</th>
          </tr>
        </thead>
        <tbody>
          {x.sz.map((s) => {
            const v = wv(line, w, s)
            return (
              <tr key={s}>
                <td>
                  <b>{s}</b>
                </td>
                <td className="num">{fmt(v.awal)}</td>
                <td className="num">−{fmt(v.inp)}</td>
                <td className="num">+{v.undo}</td>
                <td className="num">−{v.out}</td>
                <td className="num">+{v.in}</td>
                <td className="num">−{v.pout}</td>
                <td className="num">+{v.pin}</td>
                <td className="num">
                  <b>{fmt(sal(line, w, s))}</b>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="mt-3">
        <button type="button" className="btn btn-sm" onClick={onBack}>
          ‹ Kembali ke semua WS
        </button>
      </div>
    </Modal>
  )
}
