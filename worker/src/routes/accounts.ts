import { Hono } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import { deleteAccount, getAccount, listAccounts } from '../repositories/accountsRepo'
import { listFolders } from '../repositories/foldersRepo'
import type { AppContext } from '../types'

export const accountsRoutes = new Hono<AppContext>()

accountsRoutes.use('/accounts/*', requireAdmin)

accountsRoutes.get('/accounts', async (c) => {
  return c.json({ accounts: await listAccounts(c.env.DB) })
})

accountsRoutes.get('/accounts/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, id)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  return c.json({ account })
})

accountsRoutes.get('/accounts/:id/folders', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, id)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  return c.json({ folders: await listFolders(c.env.DB, id) })
})

accountsRoutes.delete('/accounts/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, id)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  await deleteAccount(c.env.DB, id)
  return c.json({ ok: true })
})
