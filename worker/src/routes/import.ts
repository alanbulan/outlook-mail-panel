import { Hono } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import { encryptSecret } from '../crypto/tokenCrypto'
import { getGraphUser, refreshImportedGraphToken, refreshImportedImapToken, tokenExpiresAt } from '../graph/oauth'
import { syncAccountMailbox } from '../graph/mail'
import { syncImapInbox } from '../imap/client'
import { upsertAccount } from '../repositories/accountsRepo'
import { addImportItem, createImportBatch, finishImportBatch, getImportBatch, listImportBatches } from '../repositories/importRepo'
import type { AppContext, ImportEntry } from '../types'

export const importRoutes = new Hono<AppContext>()

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type ImportRequest = {
  source?: string
  raw?: string
  entries?: Array<Partial<ImportEntry>>
}

function parseRawImport(raw: string): Array<Partial<ImportEntry>> {
  return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [email, password, clientId, refreshToken] = line.split('----').map((part) => part.trim())
    return { email, password, clientId, refreshToken }
  })
}

function normalizeEntry(input: Partial<ImportEntry>): ImportEntry | null {
  const email = input.email?.trim().toLowerCase() ?? ''
  const password = input.password ?? ''
  const clientId = input.clientId?.trim() ?? ''
  const refreshToken = input.refreshToken?.trim() ?? ''
  if (!EMAIL_PATTERN.test(email) || !clientId || !refreshToken) return null
  return { email, password, clientId, refreshToken }
}

function safeImportError(error: unknown): string {
  if (!(error instanceof Error)) return '微软邮箱验证失败'
  const message = error.message
  const lower = message.toLowerCase()

  if (lower.includes('invalid_grant') || lower.includes('aadsts70000') || lower.includes('aadsts700082') || lower.includes('aadsts700084')) {
    return `令牌无效、过期或已被撤销：${message}`
  }
  if (lower.includes('invalid_client') || lower.includes('aadsts7000218') || lower.includes('aadsts7000222')) {
    return `client_id 不匹配，或该应用需要 client_secret：${message}`
  }
  if (lower.includes('invalid_scope') || lower.includes('aadsts70011')) {
    return `令牌没有 Graph 邮箱读取权限，缺少 Mail.Read 或 .default 权限：${message}`
  }
  if (lower.includes('consent') || lower.includes('aadsts65001')) {
    return `账号未授权 Mail.Read 权限：${message}`
  }
  if (lower.includes('unable to read microsoft profile')) {
    return `令牌可刷新，但无法读取 Graph 账号资料 /me：${message}`
  }
  if (lower.includes('imap 命令失败') || lower.includes('authenticate') || lower.includes('xoauth2')) {
    return `IMAP 登录失败，令牌可能不是 Outlook/IMAP 权限或账号未启用 IMAP：${message}`
  }

  return `微软邮箱验证失败：${message}`
}

importRoutes.use('/import/*', requireAdmin)

importRoutes.post('/import/accounts', async (c) => {
  const body = await c.req.json<ImportRequest>().catch((): ImportRequest => ({}))
  const rawEntries = Array.isArray(body.entries) ? body.entries : parseRawImport(body.raw ?? '')
  const maxLines = Math.min(Math.max(Number(c.env.IMPORT_MAX_LINES || 500), 1), 2000)

  if (!rawEntries.length) return c.json({ error: '没有可导入的账号' }, 400)
  if (rawEntries.length > maxLines) return c.json({ error: `单批最多导入 ${maxLines} 个账号` }, 400)

  const batchId = await createImportBatch(c.env.DB, rawEntries.length, body.source === 'file' ? 'file' : 'paste')

  for (const rawEntry of rawEntries) {
    const entry = normalizeEntry(rawEntry)
    const email = rawEntry.email?.trim().toLowerCase() || 'invalid-entry'

    if (!entry) {
      await addImportItem(c.env.DB, { batchId, email, status: 'invalid_import', error: '格式错误，需要 email----password----client_id----refresh_token' })
      continue
    }

    let imapError: unknown

    try {
      const tokens = await refreshImportedImapToken(c.env, entry.clientId, entry.refreshToken)
      const accessTokenEnc = await encryptSecret(tokens.access_token, c.env.TOKEN_ENCRYPTION_KEY)
      const refreshTokenEnc = await encryptSecret(tokens.refresh_token ?? entry.refreshToken, c.env.TOKEN_ENCRYPTION_KEY)
      const account = await upsertAccount(c.env.DB, {
        email: entry.email,
        displayName: entry.email,
        clientId: entry.clientId,
        accessTokenEnc,
        refreshTokenEnc,
        tokenExpiresAt: tokenExpiresAt(tokens) ?? undefined,
        scope: tokens.scope || 'outlook.live.com outlook.office.com imap',
        status: 'active_imap',
        importBatchId: batchId,
      })

      try {
        await syncImapInbox(c.env, c.env.DB, account)
        await addImportItem(c.env.DB, { batchId, email: entry.email, status: 'success', createdAccountId: account.id })
      } catch {
        await addImportItem(c.env.DB, { batchId, email: entry.email, status: 'sync_pending', error: '账号已通过 IMAP 导入，首次同步失败，可稍后手动同步', createdAccountId: account.id })
      }
      continue
    } catch (error) {
      imapError = error
    }

    try {
      const tokens = await refreshImportedGraphToken(c.env, entry.clientId, entry.refreshToken)
      const user = await getGraphUser(tokens.access_token)
      const accessTokenEnc = await encryptSecret(tokens.access_token, c.env.TOKEN_ENCRYPTION_KEY)
      const refreshTokenEnc = await encryptSecret(tokens.refresh_token ?? entry.refreshToken, c.env.TOKEN_ENCRYPTION_KEY)
      const account = await upsertAccount(c.env.DB, {
        email: user.mail ?? user.userPrincipalName ?? entry.email,
        microsoftUserId: user.id,
        displayName: user.displayName,
        clientId: entry.clientId,
        accessTokenEnc,
        refreshTokenEnc,
        tokenExpiresAt: tokenExpiresAt(tokens) ?? undefined,
        scope: tokens.scope || 'https://graph.microsoft.com/.default',
        status: 'active',
        importBatchId: batchId,
      })

      try {
        await syncAccountMailbox(c.env, c.env.DB, account)
        await addImportItem(c.env.DB, { batchId, email: entry.email, status: 'success', createdAccountId: account.id })
      } catch {
        await addImportItem(c.env.DB, { batchId, email: entry.email, status: 'sync_pending', error: '账号已导入，首次同步失败，可稍后手动同步', createdAccountId: account.id })
      }
    } catch (graphError) {
      await addImportItem(c.env.DB, {
        batchId,
        email: entry.email,
        status: 'failed',
        error: `IMAP 通道失败：${safeImportError(imapError)}；Graph 通道失败：${safeImportError(graphError)}`,
      })
    }
  }

  await finishImportBatch(c.env.DB, batchId)
  const result = await getImportBatch(c.env.DB, batchId)
  return c.json(result, 201)
})

importRoutes.get('/import/batches', async (c) => {
  return c.json({ batches: await listImportBatches(c.env.DB) })
})

importRoutes.get('/import/batches/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: '批次 ID 无效' }, 400)
  const result = await getImportBatch(c.env.DB, id)
  if (!result.batch) return c.json({ error: '导入批次不存在' }, 404)
  return c.json(result)
})
