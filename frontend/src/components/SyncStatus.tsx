import type { Account } from '../api'

const STATUS_TEXT: Record<string, string> = {
  active: 'Graph 可用',
  active_imap: 'IMAP 可用',
  reauth_required: '需要重新授权',
  sync_error: '同步失败',
  invalid_import: '导入无效',
  deleted: '已删除',
}

export function SyncStatus({ account }: { account: Account }) {
  return (
    <span className={`status-pill status-${account.status.replaceAll('_', '-')}`}>
      {STATUS_TEXT[account.status] ?? account.status}
    </span>
  )
}
