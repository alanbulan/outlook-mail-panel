import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuthStore } from './stores/authStore'
import { AppShell } from './components/AppShell'

export function RequireAuth() {
  const token = useAuthStore((state) => state.token)
  const location = useLocation()

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
