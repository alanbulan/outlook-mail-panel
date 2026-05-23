import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { api } from '../api'
import { AccountList } from '../components/AccountList'
import { MessageList } from '../components/MessageList'
import { pageMotion } from '../utils/motion'

export function DashboardPage() {
  const queryClient = useQueryClient()
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api.accounts() })
  const messages = useQuery({ queryKey: ['messages'], queryFn: () => api.messages('?limit=12') })
  const sync = useMutation({
    mutationFn: api.syncAll,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
      queryClient.invalidateQueries({ queryKey: ['messages'] })
    },
  })

  return (
    <motion.div className="page-grid" {...pageMotion}>
      <section className="page-header span-2">
        <div>
          <span className="eyebrow">统一收件箱</span>
          <h1>邮箱管理中心</h1>
          <p className="muted">导入 refresh_token 后自动调用 Microsoft 邮箱 API，同步账号、文件夹和邮件。</p>
        </div>
        <div className="action-row action-row-right">
          <Link className="secondary-button" to="/accounts">导入账号</Link>
          <button className="primary-button" onClick={() => sync.mutate()} disabled={sync.isPending}>{sync.isPending ? '同步中' : '同步全部'}</button>
        </div>
      </section>
      <section className="panel-card">
        <h2>账号</h2>
        <AccountList accounts={accounts.data?.accounts ?? []} />
      </section>
      <section className="panel-card">
        <h2>最近邮件</h2>
        <MessageList messages={messages.data?.messages ?? []} />
      </section>
    </motion.div>
  )
}
