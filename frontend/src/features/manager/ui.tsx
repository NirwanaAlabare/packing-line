/** Potongan UI kecil layar Manager. */
import type { ReactNode } from 'react'
import { lineColor, lineName } from '../leader/apiTypes'

export type PoStatus = 'run' | 'idle' | 'done'

/** Pill H-n menuju shipment. */
export function HPill({ n, done }: { n: number; done?: boolean }) {
  const c = done ? ['#e6f5ef', '#2f9e84'] : n <= 2 ? ['#fde4e4', '#c94a4a'] : n <= 5 ? ['#fff1dc', '#a86d14'] : ['#eef0fd', '#5b6be0']
  return (
    <span className="pill font-bold whitespace-nowrap" style={{ background: c[0], color: c[1] }}>
      {n === 0 ? 'H' : n > 0 ? 'H-' + n : 'H+' + -n}
    </span>
  )
}

const ST: Record<PoStatus, [string, string, string]> = {
  run: ['Sedang dikerjakan', '#e6f5ef', '#2f9e84'],
  idle: ['Belum jalan hari ini', '#f1f2f6', '#7a8296'],
  done: ['Selesai', '#eef0fd', '#5b6be0'],
}

/** Status PO hari ini. */
export const StatusPill = ({ s }: { s: PoStatus }) => (
  <span className="pill font-bold whitespace-nowrap" style={{ background: ST[s][1], color: ST[s][2] }}>
    {s === 'run' ? '● ' : ''}
    {ST[s][0]}
  </span>
)

/** Label line berwarna, contoh "LINE 03". */
export const LineTag = ({ u }: { u: string }) => (
  <span className="pill text-ink" style={{ background: lineColor(u) + '2b' }}>
    {lineName(u)}
  </span>
)

/** Label line pendek berwarna, contoh "L03". */
export const LineChip = ({ u, children }: { u: string; children?: ReactNode }) => (
  <span className="rounded-md px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap text-ink" style={{ background: lineColor(u) + '2b' }}>
    {lineName(u).replace(/^LINE\s*/i, 'L')}
    {children}
  </span>
)
