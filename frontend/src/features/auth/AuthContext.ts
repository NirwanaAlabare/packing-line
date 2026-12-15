import { createContext, useContext } from 'react'
import type { AuthUser } from './types'

export interface AuthState {
  user: AuthUser | null
  /** true saat aplikasi baru dibuka & sedang cek token ke server */
  checking: boolean
  login: (username: string, password: string) => Promise<AuthUser>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>')
  return ctx
}
