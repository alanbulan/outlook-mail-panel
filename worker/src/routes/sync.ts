import { Hono } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import { syncAccountMailbox, syncFolderMessages } from '../graph/mail'
import { getAccount, getActiveAccounts, listAccounts, markAccountStatus } from '../repositories/accountsRepo'
import type { AppContext } from '../types'

export const syncRoutes = new Hono<AppContext>()

syncRoutes.use('/sync/*', requireAdmin)
syncRoutes.use('/accounts/:accountId/sync', requireAdmin)
syncRoutes.use('/accounts/:accountId/folders/:folderId/sync', requireAdmin)

syncRoutes.post('/sync', async (c) => {
  const accounts = await getActiveAccounts(c.env.DB, 10)
  const results = []

  for (const account of accounts) {
    try {
      const result = await syncAccountMailbox(c.env, c.env.DB, account)
      results.push({ accountId: account.id, email: account.email, ok: true, synced: result.synced, folders: result.folders })
    } catch {
      await markAccountStatus(c.env.DB, account.id, 'sync_error')
      results.push({ accountId: account.id, email: account.email, ok: false, synced: 0, folders: 0 })
    }
  }

  return c.json({ results })
})

syncRoutes.post('/accounts/:accountId/sync', async (c) => {
  const accountId = Number(c.req.param('accountId'))
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, accountId)
  if (!account) return c.json({ error: '账号不存在' }, 404)

  try {
    const result = await syncAccountMailbox(c.env, c.env.DB, account)
    return c.json({ ok: true, synced: result.synced, folders: result.folders })
  } catch {
    await markAccountStatus(c.env.DB, account.id, 'sync_error')
    return c.json({ error: '同步失败' }, 502)
  }
})

syncRoutes.post('/accounts/:accountId/folders/:folderId/sync', async (c) => {
  const accountId = Number(c.req.param('accountId'))
  const folderId = c.req.param('folderId')
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, accountId)
  if (!account) return c.json({ error: '账号不存在' }, 404)

  try {
    const result = await syncFolderMessages(c.env, c.env.DB, account, folderId)
    return c.json({ ok: true, synced: result.synced })
  } catch {
    await markAccountStatus(c.env.DB, account.id, 'sync_error')
    return c.json({ error: '文件夹同步失败' }, 502)
  }
})

syncRoutes.get('/sync/status', async (c) => {
  return c.json({ accounts: await listAccounts(c.env.DB) })
})
