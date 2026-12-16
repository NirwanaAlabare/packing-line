import ColorDot from '../../../components/ui/ColorDot'
import FilterSegment from '../../../components/ui/FilterSegment'
import SearchInput from '../../../components/ui/SearchInput'
import { cn, pct } from '../../../lib/format'
import { cartonIndex, cfull, csum, ctot, cws, nfull, WSM } from '../../../store/packingStore'
import type { OperatorState } from '../useOperator'

/** Kelompokkan worksheet per WS + style; tiap kelompok berisi daftar color-nya. */
const wsGroups = (ids: string[]) => {
  const m = new Map<string, { key: string; ws: string; sc: string; style: string; colors: { color: string; hex: string }[] }>()
  for (const id of ids) {
    const x = WSM[id]
    const key = `${x.ws}~${x.sc}~${x.style}`
    if (!m.has(key)) m.set(key, { key, ws: x.ws, sc: x.sc, style: x.style, colors: [] })
    m.get(key)!.colors.push({ color: x.color, hex: x.hex })
  }
  return [...m.values()]
}

/** Kartu daftar karton PO yang dipilih (grid nomor karton). */
export default function CartonGrid({ op }: { op: OperatorState }) {
  const { p, pl, ci, filter, cartonQuery } = op
  const nf = nfull(pl)
  const multi = p.ws.length > 1
  const q = cartonQuery.replace(/\D/g, '')
  const list = p.c
    .map((c, i) => ({ c, i }))
    // karton terhapus selalu tampil (kecuali sedang cari nomor lain) supaya isinya tidak hilang dari pandangan
    .filter(({ c }) => (q ? String(c.n).includes(q) : c.del || filter === 'all' || (filter === 'full') === cfull(c)))

  const emptyText = !p.c.length
    ? 'Packing list PO ini belum ada'
    : q ? `Karton #${q} tidak ada di PO ini` : filter === 'full' ? 'Belum ada karton full' : 'Semua karton sudah full 🎉'

  return (
    <div data-guide="cartons" className="card flex shrink-0 flex-col gap-2 px-3 py-2.5">
      {/* judul + cari + filter */}
      <div className="flex shrink-0 flex-wrap items-center gap-[9px]">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-(--c)" />
        <div className="min-w-0 basis-[calc(100%-20px)] sm:basis-0 sm:flex-1">
          <b className="block truncate text-[13.5px]" title={p.id}>
            PO {p.po} <span className="text-xs font-medium text-mute">· ✈ {p.dest}</span>
          </b>
        </div>
        <SearchInput
          value={cartonQuery}
          onChange={op.setCartonQuery}
          placeholder="Cari no karton"
          inputMode="numeric"
          accent="var(--c)"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const i = cartonIndex(pl, parseInt(cartonQuery))
              if (i >= 0) {
                op.setCartonQuery('')
                op.selectCarton(i)
              }
            }
            if (e.key === 'Escape') op.setCartonQuery('')
          }}
        />
        <FilterSegment
          color="var(--c)"
          softColor="var(--cs)"
          value={q ? null : filter}
          onChange={op.setFilter}
          options={[
            { key: 'open', label: 'Belum full', count: p.n - nf },
            { key: 'full', label: 'Full', count: nf },
            { key: 'all', label: 'Semua', count: p.n },
          ]}
        />
      </div>

      {/* worksheet di PO ini: WS + style yang sama digabung 1 chip, color-nya berjajar */}
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {wsGroups(p.ws).map((g) => (
          <span key={g.key} className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-line bg-soft px-[9px] py-[3px] text-[11px] text-ink2">
            <b className="whitespace-nowrap text-ink">WS {g.ws}</b>
            <span className="whitespace-nowrap">
              {g.sc} {g.style}
            </span>
            {g.colors.map((c) => (
              <span key={c.color} className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="text-mute">·</span>
                <ColorDot color={c.hex} />
                {c.color}
              </span>
            ))}
          </span>
        ))}
      </div>

      {/* grid karton (tablet: 2 baris saja supaya karton aktif tetap terlihat, sisanya di-scroll) */}
      <div className="grid max-h-[232px] grid-cols-[repeat(auto-fill,minmax(54px,1fr))] content-start gap-1.5 overflow-auto p-[3px] [scrollbar-width:thin] md:max-h-[max(232px,40dvh)] md:touch:max-h-[100px]">
        {list.map(({ c, i }) => {
          const t = csum(c)
          const T = ctot(c)
          const full = cfull(c)
          const on = i === ci
          return (
            <button
              key={i}
              type="button"
              title={c.del ? `Karton #${c.n} sudah dihapus dari packing list · isi ${t} pcs` : c.type}
              onClick={() => op.selectCarton(i)}
              className={cn(
                'relative flex h-11 flex-col items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] text-[12.5px] leading-tight font-bold',
                on
                  ? 'border-(--c) bg-white text-ink shadow-[0_0_0_3px_var(--cs)]'
                  : c.del
                    ? 'border-dashed border-[#efb3ba] bg-[#fff4f5] text-[#b84652]'
                    : full
                    ? 'border-[#c6e7da] bg-[#e8f6f0] text-ok'
                    : t
                      ? 'border-[#f5e0bb] bg-[#fff7ea] text-[#9a6a1d]'
                      : 'border-[#e6e9ef] bg-[#fafbfc] text-ink2',
              )}
            >
              #{c.n}
              <small className={cn('text-[9.5px] font-semibold', c.del ? 'text-[#c76771]' : full ? 'text-[#3aa78a]' : t ? 'text-[#b98a3e]' : 'text-mute')}>
                {c.del ? `dihapus · ${t}` : full ? '✓ full' : t ? `${t}/${T}` : 'kosong'}
              </small>
              {multi && (
                <span className="mt-0.5 flex justify-center gap-0.5">
                  {cws(c).map((w) => (
                    <span key={w} className="h-1.5 w-1.5 rounded-full" style={{ background: WSM[w].hex }} />
                  ))}
                </span>
              )}
              {!full && !c.del && t > 0 && <i className="absolute bottom-0 left-0 h-1 bg-[#efb45f]" style={{ width: `${pct(t, T)}%` }} />}
            </button>
          )
        })}
        {!list.length && <div className="col-span-full p-[30px] text-center text-mute">{emptyText}</div>}
      </div>
    </div>
  )
}
