import { useQueryClient } from '@tanstack/react-query'
import { NavLink, useNavigate } from 'react-router'
import { api } from '../api'
import { useAuthStore } from '../stores/authStore'

type Props = {
  children: React.ReactNode
}

export function AppShell({ children }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setToken = useAuthStore((state) => state.setToken)

  async function logout() {
    await api.logout().catch(() => undefined)
    setToken(null)
    queryClient.clear()
    navigate('/login')
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" role="img">
              <path d="M4.75 6.5h14.5v11H4.75z" />
              <path d="m5.25 7 6.75 5.2L18.75 7" />
            </svg>
          </span>
          <div className="brand-text">
            <strong>邮箱面板</strong>
            <small>Outlook 管理</small>
          </div>
        </div>
        <nav className="nav-list">
          <NavLink to="/">总览</NavLink>
          <NavLink to="/accounts">账号</NavLink>
          <NavLink to="/docs">API</NavLink>
          <NavLink to="/settings">设置</NavLink>
        </nav>
        <button className="logout-button" onClick={logout}>退出登录</button>
      </aside>
      <main className="main-panel">{children}</main>
    </div>
  )
}
