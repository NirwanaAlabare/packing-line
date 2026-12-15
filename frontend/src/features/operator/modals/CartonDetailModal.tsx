import { useState } from 'react'
import ColorDot from '../../../components/ui/ColorDot'
import Modal from '../../../components/ui/Modal'
import TxTypeBadge from '../../../components/ui/TxTypeBadge'
import { cn, dm, hm, sum } from '../../../lib/format'
import { cfull, csum, cws, lineColor, PLM, TX, WSM } from '../../../store/packingStore'
import { usePager } from '../../leader/usePager'

type Props = { pl: string; i: number; onClose: () => void }

const Empty = () => <span className="text-[#d0d4dc]">·</span>

/** Detail 1 karton: isi vs target, input per line, riwayat transaksi. */
export default function CartonDetailModal({ pl, i, onClose }: Props) {
  const [fl, setFl] = useState('') // filter line, '' = semua
  const p = PLM[pl]
  const c = p.c[i]
  const full = cfull(c)
  const cols = p.sz.filter((s) => c.slots.some((x) => x.s === s))
  const rows = cws(c)
  const tx = TX.filter((x) => x.pl === pl && ((x.ci != null ? x.ci === i : x.ctn === c.n) || x.ctn2 === c.n)).sort((a, b) => b.t - a.t)
  const sc = tx.filter((x) => x.type === 'scan' && !x.undone)
  const lines = [...new Set(sc.map((x) => x.line))].sort()
  // riwayat per halaman (10 baris), mengikuti filter line
  const hist = usePager(tx.filter((x) => !fl || x.line === fl), 10)
  const q = (l?: string | null, w?: string | null, s?: string | null) =>
    sum(
      sc.filter((x) => (!l || x.line === l) && (!w || x.w === w) && (!s || x.size === s)),
      (x) => x.qty,
    )

  const chip = (k: string, label: string, v: number) => (
    <button
      key={k || 'all'}
      type="button"
      onClick={() => {
        setFl(k)
        hist.reset()
      }}
      className={cn(
        'flex flex-col items-start rounded-[10px] border-[1.5px] px-[11px] py-[5px] text-left text-[11px]',
        fl === k ? 'border-pri bg-pri2 text-mute' : 'border-line bg-soft text-mute',
      )}
    >
      <b className={cn('num text-[15px]', fl === k ? 'text-pri' : 'text-ink')}>{v}</b>
      {label}
    </button>
  )

  const cell = (v: number, key: string) => (
    <td key={key} className="num">
      {v ? <b>{v}</b> : <Empty />}
    </td>
  )

  const colorCell = (w: string) => (
    <>
      <ColorDot color={WSM[w].hex} /> <b>{WSM[w].ws || '-'}</b> <span className="text-mute">·</span> {WSM[w].color}
    </>
  )

  const subRow = (label: string, l: string | null, cls = 'sub') => (
    <tr key={'sub' + label} className={cls}>
      <td>{label}</td>
      {cols.map((s) => (
        <td key={s} className="num">
          {q(l, null, s)}
        </td>
      ))}
      <td className="num t">{q(l)}</td>
    </tr>
  )

  return (
    <Modal title={`Karton #${c.n} · ${full ? 'Full' : 'Belum full'}`} subtitle={`PO ${p.po} · ✈ ${p.dest} · ${c.type}`} width={760} onClose={onClose}>
      {/* isi vs target */}
      <div className="ttl mb-1.5">Isi karton vs target</div>
      <table className="tbl mx">
        <thead>
          <tr>
            <th>WS · color</th>
            {cols.map((s) => (
              <th key={s}>{s}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => {
            const sl = c.slots.filter((x) => x.w === w)
            return (
              <tr key={w}>
                <td className="whitespace-nowrap">{colorCell(w)}</td>
                {cols.map((s) => {
                  const y = sl.find((x) => x.s === s)
                  return (
                    <td key={s} className="num">
                      {y ? (
                        <>
                          <b className={y.f >= y.t ? 'text-ok' : 'text-ink'}>{y.f}</b>
                          <span className="text-mute">/{y.t}</span>
                        </>
                      ) : (
                        <Empty />
                      )}
                    </td>
                  )
                })}
                <td className="num">
                  <b>{sum(sl, (x) => x.f)}</b>/{sum(sl, (x) => x.t)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* input per line */}
      <div className="mt-3.5 mb-2 flex flex-wrap items-center gap-2">
        <span className="ttl">Input per line</span>
        <div className="flex flex-wrap gap-1.5">
          {chip('', 'Semua line', csum(c))}
          {lines.map((l) => chip(l, l, q(l)))}
        </div>
      </div>
      <table className="wtb rounded-[10px] border border-line">
        <colgroup>
          <col style={{ width: fl ? 210 : 270 }} />
          {cols.map((s) => (
            <col key={s} />
          ))}
          <col style={{ width: 64 }} />
        </colgroup>
        <thead>
          <tr>
            <th>{fl ? 'Color' : 'Line · color'}</th>
            {cols.map((s) => (
              <th key={s}>{s}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {fl ? (
            <>
              {rows.map((w) => (
                <tr key={w}>
                  <td className="whitespace-nowrap">{colorCell(w)}</td>
                  {cols.map((s) => cell(q(fl, w, s), s))}
                  <td className="num t">{q(fl, w)}</td>
                </tr>
              ))}
              {subRow(`Total ${fl}`, fl)}
            </>
          ) : (
            lines.map((l) => [
              ...rows
                .filter((w) => q(l, w))
                .map((w, k) => (
                  <tr key={l + w}>
                    <td className="whitespace-nowrap">
                      {k === 0 ? (
                        <span className="pill mr-1.5 text-ink" style={{ background: lineColor(l) + '26' }}>
                          {l}
                        </span>
                      ) : (
                        <span className="mr-1.5 inline-block w-[52px]" />
                      )}
                      {colorCell(w)}
                    </td>
                    {cols.map((s) => cell(q(l, w, s), s))}
                    <td className="num t">{q(l, w)}</td>
                  </tr>
                )),
              subRow(`Total ${l}`, l),
            ])
          )}
          {!fl && !lines.length && (
            <tr>
              <td colSpan={cols.length + 2} className="p-[30px] text-center! text-mute">
                Belum ada input
              </td>
            </tr>
          )}
          {!fl && lines.length > 1 && subRow('Total semua line', null, 'sub gt')}
        </tbody>
      </table>

      {/* riwayat */}
      <div className="ttl mt-3.5 mb-1.5">Riwayat{fl ? ' ' + fl : ''}</div>
      <table className="tbl">
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Jenis</th>
            <th>Line</th>
            <th>WS · color</th>
            <th>Size</th>
            <th className="r">Qty</th>
          </tr>
        </thead>
        <tbody>
          {hist.rows.map((x) => (
            <tr key={x.id} className={x.undone ? 'x' : ''}>
              <td className="num">
                {dm(x.t)} {hm(x.t)}
              </td>
              <td className="nx">
                <TxTypeBadge type={x.type} />
              </td>
              <td>{x.line}</td>
              <td>
                <ColorDot color={WSM[x.w].hex} size={8} /> {WSM[x.w].ws || '-'} <span className="text-mute">·</span> {WSM[x.w].color}
              </td>
              <td>
                <b>{x.size}</b>
              </td>
              <td className="r num">{x.qty}</td>
            </tr>
          ))}
          {!hist.rows.length && (
            <tr>
              <td colSpan={6} className="p-[30px] text-center! text-mute">
                Belum ada riwayat
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="mt-2 flex">{hist.bar}</div>
    </Modal>
  )
}
