import { Navigate, Route, Routes } from 'react-router'
import AppLayout from './components/layout/AppLayout'
import { useAuth } from './features/auth/AuthContext'
import RequireAuth from './features/auth/RequireAuth'
import { ROLE_HOME } from './features/auth/types'
import { lineOfUser } from './features/operator/line'
import LeaderPage from './pages/LeaderPage'
import LoginPage from './pages/LoginPage'
import ManagerPage from './pages/ManagerPage'
import OperatorPage from './pages/OperatorPage'

export default function App() {
  const { user } = useAuth()
  const home = user ? ROLE_HOME[user.role] : '/login'

  return (
    <Routes>
      {/* sudah login -> langsung ke halaman role-nya */}
      <Route path="/login" element={user ? <Navigate to={home} replace /> : <LoginPage />} />

      <Route
        element={
          <RequireAuth roles={['operator']}>
            <AppLayout subtitle={(u) => `Operator · ${lineOfUser(u) ?? 'line ?'}`} />
          </RequireAuth>
        }
      >
        <Route path="/operator" element={<OperatorPage />} />
      </Route>

      <Route
        element={
          <RequireAuth roles={['leader']}>
            <AppLayout subtitle="Leader · Packing Line" />
          </RequireAuth>
        }
      >
        <Route path="/leader" element={<LeaderPage />} />
      </Route>

      <Route
        element={
          <RequireAuth roles={['manager']}>
            <AppLayout subtitle="Manager · Produksi" />
          </RequireAuth>
        }
      >
        <Route path="/manager" element={<ManagerPage />} />
      </Route>

      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  )
}
