import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../features/auth/AuthContext'
import { cn } from '../../lib/format'
import { LogoutIcon } from '../ui/icons'
import type { HeaderUser } from './Header'

/** Avatar user di header. Klik = buka menu berisi tombol Keluar. */
export default function UserMenu({ user }: { user: HeaderUser }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { logout: endSession } = useAuth()

  // tutup menu saat klik di luar / tekan Esc
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function logout() {
    setOpen(false)
    endSession() // hapus token & data user
    navigate('/login', { replace: true })
  }

  return (
    <div ref={ref} className="relative shrink-0 border-l border-line pl-2 sm:pl-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('flex items-center gap-2 rounded-[10px] py-1 pr-1.5 pl-1 text-left hover:bg-soft', open && 'bg-soft')}
      >
        <i className="grid h-[30px] w-[30px] place-items-center rounded-full bg-pri2 text-xs font-bold text-pri not-italic">{user.initials}</i>
        <div className="hidden md:block">
          <b className="block text-[12.5px] leading-tight">{user.name}</b>
          <small className="text-[10.5px] text-mute">{user.detail}</small>
        </div>
        <span className={cn('text-[10px] text-mute transition-transform', open && 'rotate-180')}>▾</span>
      </button>

      {open && (
        <div className="absolute top-[calc(100%+6px)] right-0 z-50 w-52 animate-drop rounded-xl border border-line bg-white p-1 shadow-[0_12px_30px_rgba(20,30,50,.15)]">
          <div className="border-b border-line px-2.5 pt-1.5 pb-2">
            <b className="block text-[12.5px]">{user.name}</b>
            <small className="text-[11px] text-mute">{user.detail}</small>
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold text-bad hover:bg-bad2"
          >
            <LogoutIcon />
            Keluar
          </button>
        </div>
      )}
    </div>
  )
}
