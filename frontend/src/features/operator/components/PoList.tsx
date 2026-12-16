import { useState, type CSSProperties } from 'react'
import SearchInput from '../../../components/ui/SearchInput'
import { cn, fmt, pct } from '../../../lib/format'
import { linePLs, packed, PLM, salPL, WSM } from '../../../store/packingStore'

type Props = {
  line: string
  selected: string
  onPick: (pl: string) => void
}

/** Daftar PO di line. Layar lebar: kolom kiri. HP/tablet portrait: strip geser ke samping. */
export default function PoList({ line, selected, onPick }: Props) {
  const [q, setQ] = useState('')
  const all = linePLs(line)
  const pq = q.trim().toLowerCase()
  const list = all.filter(
    (pl) => !pq || [PLM[pl].po, ...PLM[pl].ws.flatMap((w) => [w, WSM[w].color, WSM[w].sc, WSM[w].style])].join(' ').toLowerCase().includes(pq),
  )

  return (
    <section data-guide="po" className="card flex flex-col gap-1.5 p-2.5 md:min-h-0">
      <div className="flex items-center justify-between px-0.5 pb-0.5">
        <span className="ttl">PO di {line}</span>
        <span className="pill pill-pri">{(pq ? list.length + '/' : '') + all.length} PO</span>
      </div>

      <SearchInput value={q} onChange={setQ} placeholder="Cari PO / WS…" className="h-8" inputClassName="w-full" />

      <div className="hidden justify-between pr-[9px] pl-[13px] text-[10px] md:flex font-semibold tracking-[.04em] text-mute uppercase">
        <span>PO · worksheet</span>
        <span>Saldo WIP</span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin] md:min-h-0 md:flex-1 md:flex-col md:gap-1 md:overflow-x-hidden md:overflow-y-auto md:pb-0">
        {list.map((id) => {
          const p = PLM[id]
          const saldo = salPL(line, id)
          const prog = pct(packed(id), p.tot)
          const ws = p.ws.map((w) => WSM[w])
          const sub = ws.length > 1 ? `${ws.length} WS · ${ws.map((x) => x.color).join(', ')}` : `WS ${ws[0].ws} · ${ws[0].color}`
          const on = id === selected
          return (
            <button
              key={id}
              type="button"
              onClick={() => onPick(id)}
              style={{ '--pc': p.dot, '--pcs': p.dot + '22' } as CSSProperties}
              className={cn(
                'relative flex w-[168px] shrink-0 flex-col overflow-hidden rounded-[10px] md:w-auto border-[1.5px] pt-[5px] pr-[9px] pb-1.5 pl-[13px] text-left',
                on ? 'border-(--pc) bg-(--pcs)' : 'border-transparent bg-soft',
              )}
            >
              <span className="absolute inset-y-0 left-0 w-1 bg-(--pc)" />
              <div className="flex items-baseline justify-between gap-1.5">
                <b className="text-[12.5px]">PO {p.po}</b>
                <b className={cn('num text-[12.5px]', saldo <= 0 && 'text-bad')}>{fmt(saldo)}</b>
              </div>
              <div className="flex items-baseline justify-between gap-1.5 text-[10.5px] text-mute">
                <small className="truncate">{sub}</small>
                <small className="num">{prog}%</small>
              </div>
              <i className="absolute bottom-0 left-1 h-[3px] rounded-r-[3px] bg-(--pc) opacity-55" style={{ width: `calc(${prog}% - 4px)` }} />
            </button>
          )
        })}
        {!list.length && <div className="w-full px-1 py-4 text-center text-mute">PO tidak ditemukan</div>}
      </div>
    </section>
  )
}
