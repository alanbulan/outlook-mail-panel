import type { Env, GraphFolder, GraphMessage, MailAccount } from '../types'
import { setImapMessageSeen, syncImapInbox } from '../imap/client'
import { getAccessToken } from './oauth'
import { upsertMessage } from '../repositories/messagesRepo'
import { markAccountStatus, updateAccountSync } from '../repositories/accountsRepo'
import { upsertFolder } from '../repositories/foldersRepo'

type GraphListResponse<T> = {
  value?: T[]
  '@odata.nextLink'?: string
  '@odata.deltaLink'?: string
  error?: { message?: string }
}

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

const SELECT_FIELDS = [
  'id',
  'internetMessageId',
  'conversationId',
  'parentFolderId',
  'subject',
  'from',
  'toRecipients',
  'ccRecipients',
  'receivedDateTime',
  'sentDateTime',
  'hasAttachments',
  'isRead',
  'importance',
  'bodyPreview',
  'body',
].join(',')

async function graphGet<T>(env: Env, db: D1Database, account: MailAccount, url: string): Promise<GraphListResponse<T>> {
  const accessToken = await getAccessToken(env, db, account)
  const response = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` } })
  const json = await response.json() as GraphListResponse<T>
  if (!response.ok) throw new Error(json.error?.message || 'Microsoft Graph 请求失败')
  return json
}

export async function syncFolders(env: Env, db: D1Database, account: MailAccount): Promise<{ folders: number }> {
  let url: string | undefined = `${GRAPH_BASE}/me/mailFolders?$top=100&includeHiddenFolders=true`
  let folders = 0

  while (url) {
    const json: GraphListResponse<GraphFolder> = await graphGet<GraphFolder>(env, db, account, url)
    for (const folder of json.value ?? []) {
      if (!folder.id) continue
      await upsertFolder(db, account.id, folder)
      folders += 1
    }
    url = json['@odata.nextLink']
  }

  return { folders }
}

export async function syncFolderMessages(
  env: Env,
  db: D1Database,
  account: MailAccount,
  folderId = 'inbox',
): Promise<{ synced: number }> {
  if (usesImap(account)) {
    if (folderId.toLowerCase() !== 'inbox') throw new Error('IMAP 模式暂只支持收件箱同步')
    return syncImapInbox(env, db, account)
  }

  const pageSize = Math.min(Math.max(Number(env.SYNC_PAGE_SIZE || 25), 1), 50)
  const maxMessages = Math.min(Math.max(Number(env.SYNC_MAX_MESSAGES_PER_ACCOUNT || 50), 1), 200)
  let url: string | undefined = `${GRAPH_BASE}/me/mailFolders/${encodeURIComponent(folderId)}/messages?$top=${pageSize}&$orderby=receivedDateTime desc&$select=${encodeURIComponent(SELECT_FIELDS)}`
  let synced = 0

  while (url && synced < maxMessages) {
    const json: GraphListResponse<GraphMessage> = await graphGet<GraphMessage>(env, db, account, url)

    for (const message of json.value ?? []) {
      if (message.id) {
        await upsertMessage(db, account.id, message)
        synced += 1
      }
      if (synced >= maxMessages) break
    }

    url = synced < maxMessages ? json['@odata.nextLink'] : undefined
  }

  await updateAccountSync(db, account.id)
  return { synced }
}

export async function syncAccountMailbox(env: Env, db: D1Database, account: MailAccount): Promise<{ folders: number; synced: number }> {
  if (usesImap(account)) {
    const result = await syncImapInbox(env, db, account)
    return { folders: 1, synced: result.synced }
  }

  try {
    const folderResult = await syncFolders(env, db, account)
    const inboxResult = await syncFolderMessages(env, db, account, 'inbox')
    await markAccountStatus(db, account.id, 'active')
    return { folders: folderResult.folders, synced: inboxResult.synced }
  } catch {
    const result = await syncImapInbox(env, db, account)
    return { folders: 1, synced: result.synced }
  }
}

export async function syncInbox(env: Env, db: D1Database, account: MailAccount): Promise<{ synced: number; deltaLink?: string }> {
  const result = await syncAccountMailbox(env, db, account)
  return { synced: result.synced }
}

export async function markRemoteMessageRead(env: Env, db: D1Database, account: MailAccount, graphMessageId: string, isRead: boolean): Promise<void> {
  if (usesImap(account)) {
    await setImapMessageSeen(env, db, account, graphMessageId, isRead)
    return
  }

  const accessToken = await getAccessToken(env, db, account)
  const response = await fetch(`${GRAPH_BASE}/me/messages/${encodeURIComponent(graphMessageId)}`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ isRead }),
  })

  if (!response.ok) {
    const json = await response.json().catch(() => undefined) as { error?: { message?: string } } | undefined
    throw new Error(json?.error?.message || 'Microsoft Graph 已读状态更新失败')
  }
}

function usesImap(account: MailAccount): boolean {
  return account.status === 'active_imap' || Boolean(account.scope?.includes('outlook.office'))
}
