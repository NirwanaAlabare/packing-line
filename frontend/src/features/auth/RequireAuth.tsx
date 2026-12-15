import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './AuthContext'
import { ROLE_HOME, type Role } from './types'

type Props = {
  /** Role yang boleh membuka halaman ini. Kosong = semua role. */
  roles?: Role[]
  children: ReactNode
}

/** Penjaga halaman: belum login -> ke /login, role tidak sesuai -> ke halaman role-nya. */
export default function RequireAuth({ roles, children }: Props) {
  const { user, checking } = useAuth()
  const location = useLocation()

  if (checking) {
    return <div className="grid min-h-dvh place-items-center bg-bg text-[12.5px] text-mute">Memeriksa sesi…</div>
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />
  }
  return children
}
