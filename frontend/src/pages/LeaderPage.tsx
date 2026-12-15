import { useCallback, useEffect, useState } from 'react'
import Popup from '../components/ui/Popup'
import { usePopup } from '../hooks/usePopup'
import { api } from '../lib/api'
import { cn } from '../lib/format'
import { useStoreVersion } from '../store/version'
import ProgressTab from '../features/leader/tabs/ProgressTab'
import SwitchPoTab from '../features/leader/tabs/SwitchPoTab'
import TransferTab from '../features/leader/tabs/TransferTab'
import UndoTab from '../features/leader/tabs/UndoTab'
import WipLineTab from '../features/leader/tabs/WipLineTab'

type Tab = 'undo' | 'switch' | 'swpo' | 'wip' | 'prog'
/** Jenis transaksi yang punya hitungan "hari ini" di tab. */
type LdTxType = 'undo' | 'switch' | 'swpo'

const TABS: [Tab, string, LdTxType | null][] = [
  ['undo', 'Undo', 'undo'],
  ['switch', 'Transfer WIP', 'switch'],
  ['swpo', 'Switch PO', 'swpo'],
  ['wip', 'WIP Line', null],
  ['prog', 'Progress', null],
]

/**
 * Layar Leader. Semua tab sudah data asli (packingline_input / _undo / _transfer / _switch, output rfts, packing list).
 * Tab: Undo input, Transfer WIP antar line, Switch PO, WIP per line, Progress.
 */
export default function LeaderPage() {
  useStoreVersion() // render ulang setelah undo / transfer / switch
  const [tab, setTab] = useState<Tab>('undo')
  const popup = usePopup()
  // jumlah undo & transfer hari ini dari database (badge tab), diperbarui tiap 10 detik
  const [counts, setCounts] = useState<{ undo: number; transfer: number; switch: number } | null>(null)
  const loadToday = useCallback(() => {
    api<{ undo: number; transfer: number; switch: number }>('/leader/today')
      .then(setCounts)
      .catch(() => {})
  }, [])
  useEffect(() => {
    const first = window.setTimeout(loadToday, 0)
    const id = window.setInterval(loadToday, 10_000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [loadToday])
  const toastReal = (msg: string, bad?: boolean) => popup.show({ kind: bad ? 'bad' : 'ok', title: msg, sub: bad ? 'Tidak ada yang disimpan' : 'Tersimpan · saldo WIP line diperbarui' })
  // badge hari ini dari API
  const today = (t: LdTxType) => (t === 'undo' ? (counts?.undo ?? null) : t === 'switch' ? (counts?.transfer ?? null) : t === 'swpo' ? (counts?.switch ?? null) : null)

  return (
    <section className="card flex min-h-[70dvh] flex-col md:min-h-0">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-2 pt-2 [scrollbar-width:none]">
        {TABS.map(([k, label, t]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              'flex items-center gap-[7px] border-b-[2.5px] px-3 pt-[9px] pb-2.5 text-[13px] font-semibold whitespace-nowrap',
              tab === k ? 'border-pri text-pri' : 'border-transparent text-mute',
            )}
          >
            {label}
            {t && today(t) != null && (
              <span className="rounded-[9px] border border-line bg-soft px-1.5 text-[10.5px] text-ink2" title="hari ini">
                {today(t)}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* layar pendek (tablet landscape): isi tab di-scroll, tabel tetap kebagian tinggi minimal */}
      {/* Undo / Transfer / Switch PO: hanya tabelnya yang di-scroll */}
      <div className={cn('flex min-h-0 flex-1 flex-col gap-2.5 p-3 pt-2.5', (tab === 'wip' || tab === 'prog') && 'md:overflow-y-auto [scrollbar-width:thin]')}>
        {tab === 'undo' && <UndoTab toast={toastReal} onChanged={loadToday} />}
        {tab === 'switch' && <TransferTab toast={toastReal} onChanged={loadToday} todayCount={counts?.transfer ?? null} />}
        {tab === 'swpo' && <SwitchPoTab toast={toastReal} onChanged={loadToday} todayCount={counts?.switch ?? null} />}
        {tab === 'wip' && <WipLineTab />}
        {tab === 'prog' && <ProgressTab />}
      </div>

      <Popup data={popup.data} open={popup.open} />
    </section>
  )
}
