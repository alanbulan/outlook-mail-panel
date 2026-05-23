import { Hono } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import type { AppContext } from '../types'

export const settingsRoutes = new Hono<AppContext>()

settingsRoutes.use('/settings/*', requireAdmin)

settingsRoutes.get('/settings/runtime', async (c) => {
  const accounts = await c.env.DB.prepare(`
    SELECT
      COUNT(*) AS total_accounts,
      SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS graph_accounts,
      SUM(CASE WHEN status = 'active_imap' THEN 1 ELSE 0 END) AS imap_accounts,
      SUM(CASE WHEN status = 'sync_error' THEN 1 ELSE 0 END) AS sync_error_accounts,
      SUM(CASE WHEN status = 'reauth_required' THEN 1 ELSE 0 END) AS reauth_required_accounts
    FROM mail_accounts
    WHERE status != 'deleted'
  `).first<{
    total_accounts: number
    graph_accounts: number | null
    imap_accounts: number | null
    sync_error_accounts: number | null
    reauth_required_accounts: number | null
  }>()

  const messages = await c.env.DB.prepare(`
    SELECT
      COUNT(*) AS total_messages,
      SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread_messages
    FROM mail_messages
    WHERE deleted_at IS NULL
  `).first<{ total_messages: number; unread_messages: number | null }>()

  return c.json({
    config: {
      appOrigin: c.env.APP_ORIGIN,
      microsoftTenant: c.env.MICROSOFT_TENANT || 'consumers',
      microsoftRedirectUri: c.env.MICROSOFT_REDIRECT_URI,
      microsoftClientConfigured: Boolean(c.env.MICROSOFT_CLIENT_ID),
      microsoftClientSecretConfigured: Boolean(c.env.MICROSOFT_CLIENT_SECRET),
      adminPasswordHashConfigured: Boolean(c.env.ADMIN_PASSWORD_HASH),
      devPasswordEnabled: Boolean(c.env.ADMIN_PASSWORD),
      syncPageSize: Number(c.env.SYNC_PAGE_SIZE || 25),
      syncMaxMessagesPerAccount: Number(c.env.SYNC_MAX_MESSAGES_PER_ACCOUNT || 50),
      importMaxLines: Number(c.env.IMPORT_MAX_LINES || 500),
    },
    stats: {
      totalAccounts: accounts?.total_accounts ?? 0,
      graphAccounts: accounts?.graph_accounts ?? 0,
      imapAccounts: accounts?.imap_accounts ?? 0,
      syncErrorAccounts: accounts?.sync_error_accounts ?? 0,
      reauthRequiredAccounts: accounts?.reauth_required_accounts ?? 0,
      totalMessages: messages?.total_messages ?? 0,
      unreadMessages: messages?.unread_messages ?? 0,
    },
  })
})
