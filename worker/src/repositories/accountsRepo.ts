import type { MailAccount } from '../types'

type UpsertAccountInput = {
  email: string
  microsoftUserId?: string
  displayName?: string
  clientId?: string
  accessTokenEnc?: string
  refreshTokenEnc?: string
  tokenExpiresAt?: string
  scope?: string
  status?: string
  importBatchId?: number
}

export async function listAccounts(db: D1Database): Promise<Array<MailAccount & { message_count: number; unread_count: number }>> {
  const result = await db.prepare(`
    SELECT a.*,
      COUNT(m.id) AS message_count,
      SUM(CASE WHEN m.is_read = 0 THEN 1 ELSE 0 END) AS unread_count
    FROM mail_accounts a
    LEFT JOIN mail_messages m ON m.account_id = a.id AND m.deleted_at IS NULL
    WHERE a.status != 'deleted'
    GROUP BY a.id
    ORDER BY a.updated_at DESC
  `).all<MailAccount & { message_count: number; unread_count: number | null }>()

  return (result.results ?? []).map((row) => ({ ...row, unread_count: row.unread_count ?? 0 }))
}

export async function getAccount(db: D1Database, id: number): Promise<MailAccount | null> {
  return await db.prepare('SELECT * FROM mail_accounts WHERE id = ? AND status != ?').bind(id, 'deleted').first<MailAccount>()
}

export async function getActiveAccounts(db: D1Database, limit: number): Promise<MailAccount[]> {
  const result = await db.prepare(`
    SELECT * FROM mail_accounts
    WHERE status IN ('active', 'active_imap', 'sync_error')
    ORDER BY COALESCE(last_sync_at, '1970-01-01') ASC
    LIMIT ?
  `).bind(limit).all<MailAccount>()
  return result.results ?? []
}

export async function upsertAccount(db: D1Database, input: UpsertAccountInput): Promise<MailAccount> {
  await db.prepare(`
    INSERT INTO mail_accounts (
      provider, microsoft_user_id, email, display_name, client_id, access_token_enc,
      refresh_token_enc, token_expires_at, scope, status, import_batch_id, updated_at
    ) VALUES ('microsoft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(email) DO UPDATE SET
      microsoft_user_id = COALESCE(excluded.microsoft_user_id, mail_accounts.microsoft_user_id),
      display_name = COALESCE(excluded.display_name, mail_accounts.display_name),
      client_id = COALESCE(excluded.client_id, mail_accounts.client_id),
      access_token_enc = COALESCE(excluded.access_token_enc, mail_accounts.access_token_enc),
      refresh_token_enc = COALESCE(excluded.refresh_token_enc, mail_accounts.refresh_token_enc),
      token_expires_at = COALESCE(excluded.token_expires_at, mail_accounts.token_expires_at),
      scope = COALESCE(excluded.scope, mail_accounts.scope),
      status = excluded.status,
      import_batch_id = COALESCE(excluded.import_batch_id, mail_accounts.import_batch_id),
      updated_at = CURRENT_TIMESTAMP
  `).bind(
    input.microsoftUserId ?? null,
    input.email.toLowerCase(),
    input.displayName ?? null,
    input.clientId ?? null,
    input.accessTokenEnc ?? null,
    input.refreshTokenEnc ?? null,
    input.tokenExpiresAt ?? null,
    input.scope ?? null,
    input.status ?? 'active',
    input.importBatchId ?? null,
  ).run()

  const account = await db.prepare('SELECT * FROM mail_accounts WHERE email = ?').bind(input.email.toLowerCase()).first<MailAccount>()
  if (!account) throw new Error('Failed to upsert account')
  return account
}

export async function updateAccountTokens(
  db: D1Database,
  accountId: number,
  input: { accessTokenEnc: string; refreshTokenEnc?: string; tokenExpiresAt?: string; scope?: string; status?: string },
): Promise<void> {
  await db.prepare(`
    UPDATE mail_accounts
    SET access_token_enc = ?,
        refresh_token_enc = COALESCE(?, refresh_token_enc),
        token_expires_at = COALESCE(?, token_expires_at),
        scope = COALESCE(?, scope),
        status = COALESCE(?, status),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(input.accessTokenEnc, input.refreshTokenEnc ?? null, input.tokenExpiresAt ?? null, input.scope ?? null, input.status ?? null, accountId).run()
}

export async function updateAccountSync(db: D1Database, accountId: number, deltaLink?: string): Promise<void> {
  await db.prepare(`
    UPDATE mail_accounts
    SET last_sync_at = CURRENT_TIMESTAMP,
        delta_link = COALESCE(?, delta_link),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(deltaLink ?? null, accountId).run()
}

export async function markAccountStatus(db: D1Database, accountId: number, status: string): Promise<void> {
  await db.prepare('UPDATE mail_accounts SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(status, accountId).run()
}

export async function deleteAccount(db: D1Database, accountId: number): Promise<void> {
  await db.prepare('UPDATE mail_accounts SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind('deleted', accountId).run()
}
