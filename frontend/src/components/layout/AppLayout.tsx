import type { CSSProperties } from 'react'
import { Outlet } from 'react-router'
import { useStableHeight } from '../../hooks/useStableHeight'
import { useAuth } from '../../features/auth/AuthContext'
import type { AuthUser } from '../../features/auth/types'
import { lineOfUser } from '../../features/operator/line'
import GuideButton from '../../features/guide/GuideButton'
import GuideHost from '../../features/guide/GuideHost'
import { GUIDES } from '../../features/guide/registry'
import Footer from './Footer'
import Header from './Header'

type Props = {
  /** Teks di bawah judul. Bisa fungsi kalau tergantung user (misal line operator). */
  subtitle: string | ((user: AuthUser) => string)
}

/** 2 huruf awal nama, contoh "Sari Wulandari" -> "SW" */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

/**
 * Kerangka halaman: Header (atas) + isi halaman (tengah) + Footer (bawah).
 * Isi halaman diambil dari route anak lewat <Outlet />. Data user dari sesi login.
 */
export default function AppLayout({ subtitle }: Props) {
  const { user } = useAuth()
  const appH = useStableHeight()
  // operator: "Operator" di atas (avatar OP), nama line di bawah; peran lain: nama user + "Packing Line"
  const guide = user ? GUIDES[user.role] : undefined
  const op = user?.role === 'operator'
  const headerUser = op
    ? { initials: 'OP', name: 'Operator', detail: lineOfUser(user) ?? user.name }
    : {
        initials: initials(user?.name ?? ''),
        name: user?.name ?? '-',
        detail: !user ? '' : user.role === 'manager' ? 'Produksi' : 'Packing Line',
      }

  // HP & tablet portrait: halaman bisa di-scroll. Layar lebar (md, mulai 768px / tablet): pas 1 layar,
  // tingginya dikunci supaya tidak gepeng saat keyboard layar muncul.
  return (
    <div
      className="flex min-h-dvh flex-col bg-bg md:h-(--app-h) md:min-h-0 md:overflow-hidden"
      style={{ '--app-h': `${appH}px` } as CSSProperties}
    >
      <Header subtitle={typeof subtitle === 'function' ? (user ? subtitle(user) : '') : subtitle} user={headerUser} actions={guide && <GuideButton />} />
      <main className="flex flex-1 p-2 *:min-w-0 *:flex-1 sm:p-2.5 md:min-h-0">
        <Outlet />
      </main>
      <Footer />
      {guide && user && <GuideHost def={guide} username={user.username} />}
    </div>
  )
}
