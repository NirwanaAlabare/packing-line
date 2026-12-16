import { cn } from '../../../lib/format'
import type { OperatorState } from '../useOperator'

/**
 * Pilihan mode scan (di sisi kanan kotak scan). Hanya tampil kalau PO punya barcode yang sama
 * di beberapa WS (mis. TOP & BOTTOM):
 * - Set     : 1 scan = +1 ke semua WS sekaligus (semua harus belum full & ada saldo)
 * - TOP dll : 1 scan = +1 ke WS itu saja
 */
export default function ScanModeBar({ op }: { op: OperatorState }) {
  const { modeWs, names, mode } = op
  if (modeWs.length < 2) return null
  const opts = [
    { k: 'set', label: 'Set', title: `1 set = ${modeWs.map((w) => names[w].short).join(' + ')} sekaligus` },
    ...modeWs.map((w) => ({ k: w, label: names[w].short, title: `Hanya ${names[w].full}` })),
  ]
  return (
    <div data-guide="mode" className="flex min-w-0 shrink rounded-[9px] bg-soft p-0.5" role="radiogroup" aria-label="Mode scan">
      {opts.map((o) => (
        <button
          key={o.k}
          type="button"
          role="radio"
          aria-checked={mode === o.k}
          title={o.title}
          onClick={() => op.setMode(o.k)}
          className={cn(
            'h-8 max-w-[120px] min-w-0 truncate rounded-[7px] px-1.5 text-[11px] font-bold whitespace-nowrap sm:px-3 sm:text-[11.5px]',
            mode === o.k ? 'bg-ink text-white shadow-sm' : 'text-ink2 hover:text-pri',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
