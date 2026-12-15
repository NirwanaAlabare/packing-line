import { useState } from 'react'
import { cn } from '../lib/format'
import WipLineTab from '../features/leader/tabs/WipLineTab'
import CartonTab, { type CtnSel } from '../features/manager/tabs/CartonTab'
import HistoryTab from '../features/manager/tabs/HistoryTab'
import SummaryTab from '../features/manager/tabs/SummaryTab'

type Tab = 'sum' | 'wip' | 'hist' | 'ctn'

const TABS: [Tab, string][] = [
  ['sum', 'Ringkasan'],
  ['wip', 'WIP Line'],
  ['hist', 'Data & riwayat'],
  ['ctn', 'Karton'],
]

/**
 * Layar Manager (laporan, baca saja). Semua tab sudah data asli; WIP line memakai komponen Leader + export CSV.
 */
export default function ManagerPage() {
  const [tab, setTab] = useState<Tab>('sum')
  const [ctn, setCtn] = useState<CtnSel | null>(null)

  return (
    <section className="card flex min-h-[70dvh] flex-col md:min-h-0">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-2 pt-2 [scrollbar-width:none]">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              'border-b-[2.5px] px-3 pt-[9px] pb-2.5 text-[13px] font-semibold whitespace-nowrap',
              tab === k ? 'border-pri text-pri' : 'border-transparent text-mute',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* layar pendek (tablet landscape): isi tab di-scroll, tabel tetap kebagian tinggi minimal */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3 pt-2.5 md:overflow-y-auto [scrollbar-width:thin]">
        {tab === 'sum' && (
          <SummaryTab
            onPick={(key) => {
              setCtn({ k: 'po', v: key })
              setTab('ctn')
            }}
          />
        )}
        {tab === 'wip' && <WipLineTab exportable />}
        {tab === 'hist' && <HistoryTab />}
        {tab === 'ctn' && <CartonTab sel={ctn} onSel={setCtn} />}
      </div>
    </section>
  )
}
