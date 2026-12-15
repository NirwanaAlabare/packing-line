export type Role = 'operator' | 'leader' | 'manager'

export interface AuthUser {
  id: number
  name: string
  username: string
  role: Role
}

export interface LoginResponse {
  token: string
  expires_at: string
  user: AuthUser
}

/** Halaman awal tiap role setelah login. */
export const ROLE_HOME: Record<Role, string> = {
  operator: '/operator',
  leader: '/leader',
  manager: '/manager',
}

export const ROLE_LABEL: Record<Role, string> = {
  operator: 'Operator',
  leader: 'Leader',
  manager: 'Manager',
}
