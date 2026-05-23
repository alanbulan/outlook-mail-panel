import { getAuthToken } from '../stores/authStore'

export type Account = {
  id: number
  email: string
  display_name: string | null
  status: string
  last_sync_at: string | null
  message_count?: number
  unread_count?: number
  created_at: string
  updated_at: string
}

export type MailFolder = {
  id: number
  account_id: number
  graph_folder_id: string
  display_name: string
  parent_folder_id: string | null
  total_item_count: number
  unread_item_count: number
}

export type MessageSummary = {
  id: number
  account_id: number
  graph_message_id: string
  folder_id: string | null
  subject: string
  sender_name: string
  sender_email: string
  received_at: string | null
  sent_at: string | null
  has_attachments: number
  is_read: number
  importance: string | null
  preview: string
}

export type MessageDetail = MessageSummary & {
  to_recipients: string
  cc_recipients: string
  body_content_type: string | null
  body_html: string | null
  body_text: string | null
}

export type ImportEntry = {
  email: string
  password: string
  clientId: string
  refreshToken: string
}

export type ImportBatchItem = {
  id: number
  batch_id: number
  email: string
  status: string
  error: string | null
  created_account_id: number | null
  created_at: string
}

export type ImportBatch = {
  id: number
  source: string
  status: string
  total_count: number
  success_count: number
  failed_count: number
  created_at: string
  completed_at: string | null
}

export type RuntimeSettings = {
  config: {
    appOrigin: string
    microsoftTenant: string
    microsoftRedirectUri: string
    microsoftClientConfigured: boolean
    microsoftClientSecretConfigured: boolean
    adminPasswordHashConfigured: boolean
    devPasswordEnabled: boolean
    syncPageSize: number
    syncMaxMessagesPerAccount: number
    importMaxLines: number
  }
  stats: {
    totalAccounts: number
    graphAccounts: number
    imapAccounts: number
    syncErrorAccounts: number
    reauthRequiredAccounts: number
    totalMessages: number
    unreadMessages: number
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getAuthToken()
  if (token) headers.set('authorization', `Bearer ${token}`)
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')

  const apiBase = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? '/api' : 'https://apihotmail.alanbulan.bond/api'
  const response = await fetch(`${apiBase}${path}`, { ...init, headers })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('outlook_mail_panel_token')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    throw new Error(data?.error ?? '请求失败')
  }

  return data as T
}

export const api = {
  login: (password: string) => request<{ token: string; expiresAt: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  }),
  me: () => request<{ user: { id: string; role: string } }>('/auth/me'),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),
  accounts: () => request<{ accounts: Account[] }>('/accounts'),
  account: (id: number) => request<{ account: Account }>(`/accounts/${id}`),
  accountFolders: (id: number) => request<{ folders: MailFolder[] }>(`/accounts/${id}/folders`),
  deleteAccount: (id: number) => request<{ ok: true }>(`/accounts/${id}`, { method: 'DELETE' }),
  importRawAccounts: (raw: string, source: 'paste' | 'file' = 'paste') => request<{ batch: ImportBatch; items: ImportBatchItem[] }>('/import/accounts', {
    method: 'POST',
    body: JSON.stringify({ raw, source }),
  }),
  importAccounts: (entries: ImportEntry[], source: 'paste' | 'file' = 'paste') => request<{ batch: ImportBatch; items: ImportBatchItem[] }>('/import/accounts', {
    method: 'POST',
    body: JSON.stringify({ entries, source }),
  }),
  importBatches: () => request<{ batches: ImportBatch[] }>('/import/batches'),
  importBatch: (id: number) => request<{ batch: ImportBatch; items: ImportBatchItem[] }>(`/import/batches/${id}`),
  messages: (params = '') => request<{ messages: MessageSummary[] }>(`/messages${params}`),
  accountMessages: (accountId: number, params = '') => request<{ messages: MessageSummary[] }>(`/accounts/${accountId}/messages${params}`),
  folderMessages: (accountId: number, folderId: string, params = '') => request<{ messages: MessageSummary[] }>(`/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages${params}`),
  message: (accountId: number, messageId: number) => request<{ message: MessageDetail }>(`/accounts/${accountId}/messages/${messageId}`),
  markMessageRead: (accountId: number, messageId: number) => request<{ ok: true; isRead: true }>(`/accounts/${accountId}/messages/${messageId}/read`, { method: 'POST' }),
  markMessageUnread: (accountId: number, messageId: number) => request<{ ok: true; isRead: false }>(`/accounts/${accountId}/messages/${messageId}/unread`, { method: 'POST' }),
  runtimeSettings: () => request<RuntimeSettings>('/settings/runtime'),
  syncAll: () => request<{ results: Array<{ accountId: number; email: string; ok: boolean; synced: number; folders: number }> }>('/sync', { method: 'POST' }),
  syncAccount: (accountId: number) => request<{ ok: true; synced: number; folders: number }>(`/accounts/${accountId}/sync`, { method: 'POST' }),
  syncFolder: (accountId: number, folderId: string) => request<{ ok: true; synced: number }>(`/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/sync`, { method: 'POST' }),
  syncStatus: () => request<{ accounts: Account[] }>('/sync/status'),
}
