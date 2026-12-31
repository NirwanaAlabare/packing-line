import { useEffect, useState, type CSSProperties } from 'react'
import { useStableHeight } from '../hooks/useStableHeight'
import { setUnauthorizedHandler, tokenStore } from '../lib/api'
import ManagerPage from './ManagerPage'

/**
 * Halaman Manager yang ditanam (iframe) di nds_wip: tanpa header, footer & login packing-line.
 * Token dibuat nds_wip dan dikirim lewat alamat (#token=...), hanya bisa membaca laporan.
 */
export default function EmbedManagerPage() {
  const [ended, setEnded] = useState(() => !tokenStore.get())
  const height = useStableHeight()

  useEffect(() => {
    setUnauthorizedHandler(() => setEnded(true))
    // beri tahu nds_wip bahwa halaman berhasil dibuka
    window.parent.postMessage('packing-line-siap', '*')
    return () => setUnauthorizedHandler(null)
  }, [])

  if (ended) {
    return <div className="grid min-h-dvh place-items-center bg-bg text-[12.5px] text-mute">Sesi berakhir, silakan muat ulang halaman (F5).</div>
  }
  return (
    <main className="flex min-h-dvh bg-bg p-1 *:min-w-0 *:flex-1 md:h-(--app-h) md:min-h-0 md:overflow-hidden" style={{ '--app-h': `${height}px` } as CSSProperties}>
      <ManagerPage />
    </main>
  )
}
