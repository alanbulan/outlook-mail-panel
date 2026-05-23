import { connect } from 'cloudflare:sockets'
import { encryptSecret } from '../crypto/tokenCrypto'
import { refreshImportedImapToken, tokenExpiresAt, decryptAccountRefreshToken } from '../graph/oauth'
import { updateAccountTokens } from '../repositories/accountsRepo'
import { upsertFolder } from '../repositories/foldersRepo'
import { upsertMessage } from '../repositories/messagesRepo'
import type { Env, GraphMessage, MailAccount } from '../types'

const IMAP_HOST = 'outlook.office365.com'
const IMAP_PORT = 993

export async function syncImapInbox(env: Env, db: D1Database, account: MailAccount): Promise<{ synced: number }> {
  const accessToken = await getImapAccessToken(env, db, account)
  const client = await ImapSession.connect(IMAP_HOST, IMAP_PORT)

  try {
    await authenticateInbox(client, account.email, accessToken)
    const search = await client.command('UID SEARCH ALL')
    const uids = parseSearchUids(search).slice(-Math.min(Math.max(Number(env.SYNC_MAX_MESSAGES_PER_ACCOUNT || 50), 1), 100))
    if (!uids.length) return { synced: 0 }

    await upsertFolder(db, account.id, {
      id: 'inbox',
      displayName: 'Inbox',
      parentFolderId: undefined,
      totalItemCount: uids.length,
      unreadItemCount: 0,
    })

    let synced = 0
    const chunks = chunk(uids, 20)
    for (const ids of chunks) {
      const raw = await client.command(`UID FETCH ${ids.join(',')} (UID FLAGS INTERNALDATE BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO CC DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING)] BODY.PEEK[TEXT]<0.20000>)`)
      for (const message of parseFetchedMessages(raw, account.email)) {
        await upsertMessage(db, account.id, message)
        synced += 1
      }
    }

    return { synced }
  } finally {
    await client.close().catch(() => undefined)
  }
}

export async function setImapMessageSeen(env: Env, db: D1Database, account: MailAccount, graphMessageId: string, seen: boolean): Promise<void> {
  const uid = graphMessageId.match(/^imap-(\d+)$/)?.[1]
  if (!uid) throw new Error('IMAP 邮件 UID 无效')
  const accessToken = await getImapAccessToken(env, db, account)
  const client = await ImapSession.connect(IMAP_HOST, IMAP_PORT)

  try {
    await authenticateInbox(client, account.email, accessToken)
    await client.command(`UID STORE ${uid} ${seen ? '+FLAGS.SILENT' : '-FLAGS.SILENT'} (\\Seen)`)
  } finally {
    await client.close().catch(() => undefined)
  }
}

async function getImapAccessToken(env: Env, db: D1Database, account: MailAccount): Promise<string> {
  const refreshToken = await decryptAccountRefreshToken(env, account)
  const tokens = await refreshImportedImapToken(env, account.client_id || env.MICROSOFT_CLIENT_ID, refreshToken)
  const accessTokenEnc = await encryptSecret(tokens.access_token, env.TOKEN_ENCRYPTION_KEY)
  const refreshTokenEnc = tokens.refresh_token ? await encryptSecret(tokens.refresh_token, env.TOKEN_ENCRYPTION_KEY) : undefined
  await updateAccountTokens(db, account.id, {
    accessTokenEnc,
    refreshTokenEnc,
    tokenExpiresAt: tokenExpiresAt(tokens) ?? undefined,
    scope: tokens.scope || 'https://outlook.office.com/IMAP.AccessAsUser.All',
    status: 'active_imap',
  })
  return tokens.access_token
}

async function authenticateInbox(client: ImapSession, email: string, accessToken: string): Promise<void> {
  await client.command('CAPABILITY')
  await client.command(`AUTHENTICATE XOAUTH2 ${xoauth2(email, accessToken)}`)
  await client.command('SELECT INBOX')
}

class ImapSession {
  private tag = 1
  private reader: ReadableStreamDefaultReader<Uint8Array>
  private writer: WritableStreamDefaultWriter<Uint8Array>
  private decoder = new TextDecoder()
  private encoder = new TextEncoder()
  private buffer = ''

  private constructor(socket: Socket) {
    this.reader = socket.readable.getReader()
    this.writer = socket.writable.getWriter()
  }

  static async connect(host: string, port: number) {
    const socket = connect({ hostname: host, port }, { secureTransport: 'on', allowHalfOpen: false })
    const session = new ImapSession(socket)
    await session.readUntil(/\* OK|\* PREAUTH/i)
    return session
  }

  async command(command: string): Promise<string> {
    const tag = `A${String(this.tag++).padStart(4, '0')}`
    await this.writer.write(this.encoder.encode(`${tag} ${command}\r\n`))
    const output = await this.readUntil(new RegExp(`${tag} (OK|NO|BAD)`, 'i'))
    if (new RegExp(`${tag} (NO|BAD)`, 'i').test(output)) throw new Error(`IMAP 命令失败：${output.slice(-500)}`)
    return output
  }

  async close() {
    await this.command('LOGOUT').catch(() => undefined)
    await this.writer.close().catch(() => undefined)
    await this.reader.cancel().catch(() => undefined)
  }

  private async readUntil(pattern: RegExp): Promise<string> {
    while (!pattern.test(this.buffer)) {
      const chunk = await this.reader.read()
      if (chunk.done) break
      this.buffer += this.decoder.decode(chunk.value, { stream: true })
    }

    const output = this.buffer
    this.buffer = ''
    return output
  }
}

function xoauth2(email: string, accessToken: string) {
  return btoa(`user=${email}\x01auth=Bearer ${accessToken}\x01\x01`)
}

function parseSearchUids(raw: string): string[] {
  const line = raw.split(/\r?\n/).find((item) => item.includes('SEARCH')) ?? ''
  return line.replace(/^\* SEARCH\s*/i, '').trim().split(/\s+/).filter(Boolean)
}

function parseFetchedMessages(raw: string, fallbackEmail: string): GraphMessage[] {
  const parts = raw.split(/\r?\n\* \d+ FETCH /).filter((part) => /UID \d+/i.test(part))
  return parts.map((part) => {
    const uid = part.match(/UID (\d+)/i)?.[1] ?? crypto.randomUUID()
    const headers = part.match(/BODY\[HEADER\.FIELDS[\s\S]*?\]\s*\{\d+\}\r?\n([\s\S]*?)\r?\n\)/i)?.[1] ?? part
    const rawText = part.match(/BODY\[TEXT\]<0>\s*\{\d+\}\r?\n([\s\S]*?)(?:\r?\n\)|\r?\nA\d+)/i)?.[1] ?? ''
    const preview = decodeBodyText(rawText, headers).trim().slice(0, 1200)
    const from = decodeMimeWords(header(headers, 'from'))
    const subject = decodeMimeWords(header(headers, 'subject'))
    const date = header(headers, 'date')
    const messageId = header(headers, 'message-id')
    const senderEmail = from.match(/<([^>]+)>/)?.[1] ?? from.match(/[\w.!#$%&'*+/=?^`{|}~-]+@[\w.-]+/)?.[0] ?? fallbackEmail
    const senderName = from.replace(/<[^>]+>/, '').replaceAll('"', '').trim()

    return {
      id: `imap-${uid}`,
      internetMessageId: messageId || `imap-${uid}`,
      conversationId: undefined,
      parentFolderId: 'inbox',
      subject: subject || '无主题',
      from: { emailAddress: { name: senderName, address: senderEmail } },
      toRecipients: [],
      ccRecipients: [],
      receivedDateTime: date ? new Date(date).toISOString() : new Date().toISOString(),
      sentDateTime: date ? new Date(date).toISOString() : undefined,
      hasAttachments: false,
      isRead: part.includes('\\Seen'),
      importance: 'normal',
      bodyPreview: preview,
      body: { contentType: 'text', content: preview },
    }
  })
}

function header(raw: string, name: string) {
  const match = raw.match(new RegExp(`^${name}:\\s*([\\s\\S]*?)(?=\\r?\\n[A-Za-z-]+:|\\r?\\n\\r?\\n|$)`, 'im'))
  return match?.[1]?.replace(/\r?\n[\t ]+/g, ' ').trim() ?? ''
}

function decodeBodyText(rawText: string, headers: string): string {
  let source = rawText.trim()
  const plainPart = source.match(/content-type:\s*text\/plain[\s\S]*?\r?\n\r?\n([\s\S]*?)(?=\r?\n--[^\r\n]+|$)/i)?.[1]
  if (plainPart) source = plainPart.trim()

  const inlineHeaders = source.match(/^([\s\S]*?\r?\n\r?\n)([\s\S]*)$/)
  const mimeHeaders = inlineHeaders?.[1] ?? headers
  if (inlineHeaders && /content-(type|transfer-encoding):/i.test(inlineHeaders[1])) source = inlineHeaders[2]

  const charset = (mimeHeaders.match(/charset=["']?([^"';\s]+)/i)?.[1] || headers.match(/charset=["']?([^"';\s]+)/i)?.[1] || 'utf-8').trim()
  const encoding = (mimeHeaders.match(/content-transfer-encoding:\s*([^\s;]+)/i)?.[1] || headers.match(/content-transfer-encoding:\s*([^\s;]+)/i)?.[1] || '').toLowerCase()

  if (encoding === 'quoted-printable' || /=\r?\n|=[0-9a-f]{2}/i.test(source)) return normalizeDecodedText(decodeQuotedPrintable(source, charset))
  if (encoding === 'base64') return normalizeDecodedText(decodeBase64Text(source, charset))
  return normalizeDecodedText(decodeMimeWords(source))
}

function decodeMimeWords(value: string): string {
  return value.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_match, charset: string, encoding: string, text: string) => {
    if (encoding.toLowerCase() === 'b') return decodeBase64Text(text, charset)
    return decodeQuotedPrintable(text.replaceAll('_', ' '), charset)
  })
}

function decodeQuotedPrintable(value: string, charset = 'utf-8'): string {
  const compact = value.replace(/=\r?\n/g, '')
  const bytes: number[] = []
  for (let index = 0; index < compact.length; index += 1) {
    if (compact[index] === '=' && /^[0-9a-f]{2}$/i.test(compact.slice(index + 1, index + 3))) {
      bytes.push(Number.parseInt(compact.slice(index + 1, index + 3), 16))
      index += 2
    } else {
      bytes.push(compact.charCodeAt(index) & 0xff)
    }
  }
  return decodeBytes(bytes, charset)
}

function decodeBase64Text(value: string, charset = 'utf-8'): string {
  const binary = atob(value.replace(/\s+/g, ''))
  return decodeBytes(Array.from(binary, (char) => char.charCodeAt(0)), charset)
}

function decodeBytes(bytes: number[], charset = 'utf-8'): string {
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes))
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes))
  }
}

function normalizeDecodedText(value: string): string {
  return value
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = []
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size))
  return result
}
