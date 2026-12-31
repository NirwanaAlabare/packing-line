import type { ReactNode } from 'react'
import { LOGO_URL } from '../../lib/base'
import Clock from './Clock'
import UserMenu from './UserMenu'

export type HeaderUser = {
  initials: string
  name: string
  detail: string
}

type Props = {
  /** Teks kecil di bawah "Packing Line", contoh "Operator · LINE 01". */
  subtitle: string
  user: HeaderUser
  /** Isi tambahan di sisi kanan sebelum jam (opsional). */
  actions?: ReactNode
}

export default function Header({ subtitle, user, actions }: Props) {
  return (
    <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-white px-2.5 sm:gap-3 sm:px-3.5">
      {/* scale: gambar logo punya tepi kosong, dibesarkan supaya jelas di ukuran kecil */}
      <img src={LOGO_URL} alt="" className="h-8 w-8 shrink-0 scale-125" />
      <div className="min-w-0">
        <b className="block text-sm leading-tight font-bold whitespace-nowrap">Packing Line</b>
        <small className="block truncate text-[11px] text-mute">{subtitle}</small>
      </div>

      <div className="flex-1" />

      {actions}
      <div className="hidden md:block">
        <Clock />
      </div>

      <UserMenu user={user} />
    </header>
  )
}
