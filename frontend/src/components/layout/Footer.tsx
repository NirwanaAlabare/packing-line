import { useEffect, useState } from 'react'
import { ExpandIcon, ShrinkIcon } from '../ui/icons'
import { useOnline } from '../../lib/connection'
import { cn } from '../../lib/format'

/** Browser mendukung layar penuh? (iPhone/iPad Safari tidak) */
const CAN_FS = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen

/** Tombol layar penuh: sembunyikan address bar & tab browser (berguna di tablet). */
function FullscreenButton() {
  const [full, setFull] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  if (!CAN_FS) return null
  const toggle = () => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  return (
    <button
      type="button"
      onClick={toggle}
      title={full ? 'Keluar layar penuh' : 'Layar penuh'}
      className="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-ink2 hover:bg-pri2 hover:text-pri"
    >
      {full ? <ShrinkIcon /> : <ExpandIcon />}
      {full ? 'Keluar layar penuh' : 'Layar penuh'}
    </button>
  )
}

export default function Footer() {
  const online = useOnline()
  return (
    <footer data-guide="footer" className="flex h-7 shrink-0 items-center justify-between border-t border-line bg-white px-3.5 text-[11px] text-mute">
      <span>© {new Date().getFullYear()} Packing Line</span>
      <div className="flex items-center gap-3">
        <FullscreenButton />
        {/* status koneksi ke server: merah = scan/perubahan tidak akan tersimpan */}
        <span className={cn('flex items-center gap-1.5 font-semibold', online ? 'text-ok' : 'text-bad')}>
          {/* titik berkedip: hijau dengan gelombang (terhubung), merah berdenyut (terputus) */}
          <span className="relative flex h-2 w-2">
            {online && <i className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />}
            <i className={cn('relative inline-flex h-2 w-2 rounded-full', online ? 'bg-ok' : 'animate-pulse bg-bad')} />
          </span>
          {online ? 'Terhubung' : 'Terputus'}
        </span>
      </div>
    </footer>
  )
}
