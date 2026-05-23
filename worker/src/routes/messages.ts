import { Hono } from 'hono'
import type { Context } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import { getAccount } from '../repositories/accountsRepo'
import { markRemoteMessageRead } from '../graph/mail'
import { getFolder } from '../repositories/foldersRepo'
import { getMessage, listMessages, updateMessageRead } from '../repositories/messagesRepo'
import type { AppContext } from '../types'

export const messagesRoutes = new Hono<AppContext>()

messagesRoutes.use('/messages/*', requireAdmin)
messagesRoutes.use('/accounts/:accountId/messages/*', requireAdmin)
messagesRoutes.use('/accounts/:accountId/folders/:folderId/messages', requireAdmin)

function readPaging(c: Context<AppContext>) {
  const limit = Number(c.req.query('limit') ?? 50)
  const offset = Number(c.req.query('offset') ?? 0)
  return { limit, offset, q: c.req.query('q') ?? '', folderId: c.req.query('folderId') ?? '' }
}

messagesRoutes.get('/messages', async (c) => {
  const { limit, offset, q } = readPaging(c)
  return c.json({ messages: await listMessages(c.env.DB, undefined, limit, offset, q) })
})

messagesRoutes.get('/accounts/:accountId/messages', async (c) => {
  const accountId = Number(c.req.param('accountId'))
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, accountId)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  const { limit, offset, q, folderId } = readPaging(c)
  return c.json({ messages: await listMessages(c.env.DB, accountId, limit, offset, q, folderId) })
})

messagesRoutes.get('/accounts/:accountId/folders/:folderId/messages', async (c) => {
  const accountId = Number(c.req.param('accountId'))
  const folderId = c.req.param('folderId')
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  const account = await getAccount(c.env.DB, accountId)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  const folder = await getFolder(c.env.DB, accountId, folderId)
  if (!folder && folderId !== 'inbox') return c.json({ error: '文件夹不存在' }, 404)
  const { limit, offset, q } = readPaging(c)
  return c.json({ messages: await listMessages(c.env.DB, accountId, limit, offset, q, folderId) })
})

messagesRoutes.get('/accounts/:accountId/messages/:messageId', async (c) => {
  const accountId = Number(c.req.param('accountId'))
  const messageId = Number(c.req.param('messageId'))
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  if (!Number.isInteger(messageId) || messageId <= 0) return c.json({ error: '邮件 ID 无效' }, 400)
  const message = await getMessage(c.env.DB, accountId, messageId)
  if (!message) return c.json({ error: '邮件不存在' }, 404)
  return c.json({ message })
})

messagesRoutes.post('/accounts/:accountId/messages/:messageId/read', async (c) => {
  return setReadState(c, true)
})

messagesRoutes.post('/accounts/:accountId/messages/:messageId/unread', async (c) => {
  return setReadState(c, false)
})

async function setReadState(c: Context<AppContext>, isRead: boolean) {
  const accountId = Number(c.req.param('accountId'))
  const messageId = Number(c.req.param('messageId'))
  if (!Number.isInteger(accountId) || accountId <= 0) return c.json({ error: '账号 ID 无效' }, 400)
  if (!Number.isInteger(messageId) || messageId <= 0) return c.json({ error: '邮件 ID 无效' }, 400)

  const account = await getAccount(c.env.DB, accountId)
  if (!account) return c.json({ error: '账号不存在' }, 404)
  const message = await getMessage(c.env.DB, accountId, messageId) as { graph_message_id: string } | null
  if (!message) return c.json({ error: '邮件不存在' }, 404)

  try {
    await markRemoteMessageRead(c.env, c.env.DB, account, message.graph_message_id, isRead)
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : '已读状态更新失败' }, 502)
  }

  await updateMessageRead(c.env.DB, accountId, messageId, isRead)
  return c.json({ ok: true, isRead })
}
