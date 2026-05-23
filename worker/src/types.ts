export type Env = {
  DB: D1Database
  KV: KVNamespace
  APP_ORIGIN: string
  MICROSOFT_TENANT: string
  MICROSOFT_CLIENT_ID: string
  MICROSOFT_CLIENT_SECRET?: string
  MICROSOFT_REDIRECT_URI: string
  SYNC_PAGE_SIZE: string
  SYNC_MAX_MESSAGES_PER_ACCOUNT: string
  IMPORT_MAX_LINES: string
  JWT_SECRET: string
  ADMIN_PASSWORD_HASH?: string
  ADMIN_PASSWORD?: string
  TOKEN_ENCRYPTION_KEY: string
}

export type AppContext = {
  Bindings: Env
  Variables: {
    session: SessionClaims
  }
}

export type SessionClaims = {
  sub: string
  sid: string
  exp: number
}

export type MailAccount = {
  id: number
  provider: string
  microsoft_user_id: string | null
  email: string
  display_name: string | null
  client_id: string | null
  access_token_enc: string | null
  refresh_token_enc: string | null
  password_enc_optional: string | null
  token_expires_at: string | null
  scope: string | null
  status: string
  last_sync_at: string | null
  delta_link: string | null
  import_batch_id: number | null
  created_at: string
  updated_at: string
}

export type ImportEntry = {
  email: string
  password: string
  clientId: string
  refreshToken: string
}

export type GraphTokenSet = {
  access_token: string
  refresh_token?: string
  expires_in?: number
  scope?: string
  token_type?: string
}

export type GraphUser = {
  id: string
  displayName?: string
  mail?: string
  userPrincipalName?: string
}

export type GraphFolder = {
  id: string
  displayName?: string
  parentFolderId?: string
  totalItemCount?: number
  unreadItemCount?: number
}

export type GraphMessage = {
  id: string
  internetMessageId?: string
  conversationId?: string
  parentFolderId?: string
  subject?: string
  from?: { emailAddress?: { name?: string; address?: string } }
  toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>
  ccRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>
  receivedDateTime?: string
  sentDateTime?: string
  hasAttachments?: boolean
  isRead?: boolean
  importance?: string
  bodyPreview?: string
  body?: { contentType?: string; content?: string }
}
