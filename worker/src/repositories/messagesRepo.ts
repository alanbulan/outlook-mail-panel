import type { GraphMessage } from '../types'

function serializeRecipients(value: GraphMessage['toRecipients']) {
  return JSON.stringify((value ?? []).map((item) => ({
    name: item.emailAddress?.name ?? '',
    email: item.emailAddress?.address ?? '',
  })))
}

export async function upsertMessage(db: D1Database, accountId: number, message: GraphMessage): Promise<void> {
  await db.prepare(`
    INSERT INTO mail_messages (
      account_id, graph_message_id, internet_message_id, conversation_id, folder_id,
      subject, sender_name, sender_email, to_recipients, cc_recipients,
      received_at, sent_at, has_attachments, is_read, importance, preview,
      body_content_type, body_html, body_text, raw_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(account_id, graph_message_id) DO UPDATE SET
      internet_message_id = excluded.internet_message_id,
      conversation_id = excluded.conversation_id,
      folder_id = excluded.folder_id,
      subject = excluded.subject,
      sender_name = excluded.sender_name,
      sender_email = excluded.sender_email,
      to_recipients = excluded.to_recipients,
      cc_recipients = excluded.cc_recipients,
      received_at = excluded.received_at,
      sent_at = excluded.sent_at,
      has_attachments = excluded.has_attachments,
      is_read = excluded.is_read,
      importance = excluded.importance,
      preview = excluded.preview,
      body_content_type = excluded.body_content_type,
      body_html = excluded.body_html,
      body_text = excluded.body_text,
      raw_json = excluded.raw_json,
      deleted_at = NULL,
      updated_at = CURRENT_TIMESTAMP
  `).bind(
    accountId,
    message.id,
    message.internetMessageId ?? null,
    message.conversationId ?? null,
    message.parentFolderId ?? null,
    message.subject ?? '',
    message.from?.emailAddress?.name ?? '',
    message.from?.emailAddress?.address?.toLowerCase() ?? '',
    serializeRecipients(message.toRecipients),
    serializeRecipients(message.ccRecipients),
    message.receivedDateTime ?? null,
    message.sentDateTime ?? null,
    message.hasAttachments ? 1 : 0,
    message.isRead ? 1 : 0,
    message.importance ?? null,
    message.bodyPreview ?? '',
    message.body?.contentType ?? null,
    message.body?.contentType?.toLowerCase() === 'html' ? message.body?.content ?? '' : null,
    message.body?.contentType?.toLowerCase() !== 'html' ? message.body?.content ?? '' : null,
    JSON.stringify(message),
  ).run()
}

export async function listMessages(db: D1Database, accountId?: number, limit = 50, offset = 0, q = '', folderId = '') {
  const safeLimit = Math.min(Math.max(limit, 1), 100)
  const safeOffset = Math.max(offset, 0)
  const filters = ['deleted_at IS NULL']
  const binds: unknown[] = []

  if (accountId) {
    filters.push('account_id = ?')
    binds.push(accountId)
  }

  if (folderId.trim()) {
    filters.push('folder_id = ?')
    binds.push(folderId.trim())
  }

  if (q.trim()) {
    filters.push('(subject LIKE ? OR sender_email LIKE ? OR preview LIKE ?)')
    const like = `%${q.trim()}%`
    binds.push(like, like, like)
  }

  const result = await db.prepare(`
    SELECT id, account_id, graph_message_id, folder_id, subject, sender_name, sender_email,
      received_at, sent_at, has_attachments, is_read, importance, preview
    FROM mail_messages
    WHERE ${filters.join(' AND ')}
    ORDER BY COALESCE(received_at, sent_at, created_at) DESC
    LIMIT ? OFFSET ?
  `).bind(...binds, safeLimit, safeOffset).all()

  return result.results ?? []
}

export async function getMessage(db: D1Database, accountId: number, messageId: number) {
  return await db.prepare(`
    SELECT * FROM mail_messages
    WHERE account_id = ? AND id = ? AND deleted_at IS NULL
  `).bind(accountId, messageId).first()
}

export async function updateMessageRead(db: D1Database, accountId: number, messageId: number, isRead: boolean): Promise<void> {
  await db.prepare(`
    UPDATE mail_messages
    SET is_read = ?, updated_at = CURRENT_TIMESTAMP
    WHERE account_id = ? AND id = ? AND deleted_at IS NULL
  `).bind(isRead ? 1 : 0, accountId, messageId).run()
}
