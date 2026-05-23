import { FormEvent, useState } from 'react'
import { motion } from 'motion/react'
import { useLocation, useNavigate } from 'react-router'
import { api } from '../api'
import { useAuthStore } from '../stores/authStore'
import { pageMotion } from '../utils/motion'

export function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const setToken = useAuthStore((state) => state.setToken)
  const navigate = useNavigate()
  const location = useLocation()
  const from = typeof location.state === 'object' && location.state && 'from' in location.state ? String(location.state.from) : '/'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const result = await api.login(password)
      setToken(result.token)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-screen">
      <motion.form className="login-card" onSubmit={submit} {...pageMotion}>
        <span className="eyebrow">私有邮箱管理</span>
        <h1>登录管理面板</h1>
        <p>请输入 Worker 中配置的管理员密码。</p>
        <label>
          管理员密码
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoFocus />
        </label>
        {error && <div className="form-error">{error}</div>}
        <div className="action-row action-row-center">
          <button className="primary-button" disabled={loading}>{loading ? '正在登录' : '登录'}</button>
        </div>
      </motion.form>
    </main>
  )
}
