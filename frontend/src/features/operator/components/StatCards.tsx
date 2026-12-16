import type { CSSProperties, ReactNode } from 'react'
import { BoxIcon, ChartIcon, LayerIcon } from '../../../components/ui/icons'
import { fmt, pct } from '../../../lib/format'
import { packed, PLM, salLine } from '../../../store/packingStore'
import { opStats } from '../selectors'

export type StatKey = 'input' | 'wip' | 'progress'

type Props = {
  line: string
  pl: string
  onOpen: (k: StatKey) => void
}

/** 3 kotak ringkasan di atas: Input hari ini, Saldo WIP, Progress PO. */
export default function StatCards({ line, pl, onOpen }: Props) {
  const st = opStats(line)
  const p = PLM[pl]

  const cards: { k: StatKey; label: string; value: ReactNode; unit: ReactNode; bg: string; fg: string; icon: ReactNode }[] = [
    {
      k: 'input',
      label: `Input ${line} hari ini`,
      value: st.pcs,
      unit: (
        <>
          pcs · ke {st.ctn} karton <em className="text-ok not-italic">({st.ctnFull} full)</em>
        </>
      ),
      bg: '#eef0fd',
      fg: '#5b6be0',
      icon: <BoxIcon />,
    },
    { k: 'wip', label: 'Saldo WIP', value: fmt(salLine(line)), unit: 'pcs', bg: '#fdf2e3', fg: '#c98625', icon: <LayerIcon /> },
    { k: 'progress', label: 'Progress PO', value: pct(packed(pl), p.tot) + '%', unit: '', bg: '#e8f2fa', fg: '#3d8fcb', icon: <ChartIcon /> },
  ]

  return (
    <div data-guide="stats" className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-[1.7fr_1fr_1fr]">
      {cards.map((c, idx) => (
        <button
          key={c.k}
          type="button"
          onClick={() => onOpen(c.k)}
          style={{ '--bgc': c.bg, '--fgc': c.fg } as CSSProperties}
          className={`flex min-w-0 items-center gap-2.5 rounded-xl border ${idx === 0 ? 'col-span-2 sm:col-span-1' : ''} border-[rgba(30,40,70,.04)] bg-(--bgc) px-2.5 py-2 text-left transition-transform active:scale-[.97]`}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-white text-(--fgc)">{c.icon}</span>
          <div className="min-w-0">
            <small className="block truncate text-[10.5px] font-semibold text-ink2">{c.label}</small>
            <b className="num block truncate text-[19px] leading-tight font-extrabold text-(--fgc)">
              {c.value} <span className="text-[11px] font-semibold text-ink2">{c.unit}</span>
            </b>
          </div>
          <span className="ml-auto text-[15px] text-(--fgc) opacity-50">›</span>
        </button>
      ))}
    </div>
  )
}
