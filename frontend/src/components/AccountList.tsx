import { motion } from 'motion/react'
import { Link } from 'react-router'
import type { Account } from '../api'
import { listItemMotion } from '../utils/motion'
import { SyncStatus } from './SyncStatus'

export function AccountList({ accounts }: { accounts: Account[] }) {
  if (!accounts.length) {
    return <div className="empty-card">还没有账号。请先粘贴导出文本进行批量导入。</div>
  }

  return (
    <div className="card-list">
      {accounts.map((account, index) => (
        <motion.div key={account.id} {...listItemMotion} transition={{ ...listItemMotion.transition, delay: index * 0.025 }}>
          <Link className="account-card" to={`/accounts/${account.id}`}>
            <div>
              <strong>{account.display_name || account.email}</strong>
              <span>{account.email}</span>
            </div>
            <div className="account-meta">
              <SyncStatus account={account} />
              <span>{account.unread_count ?? 0} 封未读</span>
            </div>
          </Link>
        </motion.div>
      ))}
    </div>
  )
}
