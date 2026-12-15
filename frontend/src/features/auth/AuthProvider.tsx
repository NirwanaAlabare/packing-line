import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, setUnauthorizedHandler, tokenStore } from '../../lib/api'
import { AuthContext, type AuthState } from './AuthContext'
import type { AuthUser, LoginResponse } from './types'

const USER_KEY = 'pl_user'

function readUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw && tokenStore.get() ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

/** Menyimpan sesi login (token + data user) dan membagikannya ke seluruh aplikasi. */
export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(readUser)
  const [checking, setChecking] = useState(() => tokenStore.get() != null)

  const logout = useCallback(() => {
    tokenStore.clear()
    localStorage.removeItem(USER_KEY)
    setUser(null)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<LoginResponse>('/auth/login', { method: 'POST', body: { username, password } })
    tokenStore.set(res.token)
    localStorage.setItem(USER_KEY, JSON.stringify(res.user))
    setUser(res.user)
    return res.user
  }, [])

  // token habis/ditolak server -> keluar otomatis
  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  // saat aplikasi dibuka: cek token masih berlaku & user masih aktif
  useEffect(() => {
    if (!tokenStore.get()) return
    api<{ user: AuthUser }>('/auth/me')
      .then((res) => {
        localStorage.setItem(USER_KEY, JSON.stringify(res.user))
        setUser(res.user)
      })
      .catch((e) => {
        // server mati/jaringan putus: tetap pakai sesi tersimpan
        if (e instanceof ApiError && e.status !== 0) logout()
      })
      .finally(() => setChecking(false))
  }, [logout])

  const value = useMemo<AuthState>(() => ({ user, checking, login, logout }), [user, checking, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
