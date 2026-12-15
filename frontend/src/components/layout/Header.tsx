import type { ReactNode } from 'react'
import { BoxIcon } from '../ui/icons'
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
      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-linear-135 from-[#7b89ee] to-pri text-white">
        <BoxIcon size={16} />
      </div>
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
