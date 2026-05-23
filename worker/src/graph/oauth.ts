import type { Env, GraphTokenSet, GraphUser, MailAccount } from '../types'
import { decryptSecret, encryptSecret } from '../crypto/tokenCrypto'
import { updateAccountTokens, markAccountStatus } from '../repositories/accountsRepo'

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'
const LIVE_TOKEN_URL = 'https://login.live.com/oauth20_token.srf'

function tenant(env: Env): string {
  return env.MICROSOFT_TENANT || 'consumers'
}

function tokenTenants(env: Env): string[] {
  return Array.from(new Set([tenant(env), 'common', 'consumers'].filter(Boolean)))
}

export function microsoftAuthorizeUrl(env: Env, state: string, codeChallenge: string): string {
  const url = new URL(`https://login.microsoftonline.com/${tenant(env)}/oauth2/v2.0/authorize`)
  url.searchParams.set('client_id', env.MICROSOFT_CLIENT_ID)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', env.MICROSOFT_REDIRECT_URI)
  url.searchParams.set('response_mode', 'query')
  url.searchParams.set('scope', 'openid profile email offline_access User.Read Mail.Read MailboxSettings.Read')
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

export async function exchangeCode(env: Env, code: string, codeVerifier: string): Promise<GraphTokenSet> {
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.MICROSOFT_REDIRECT_URI,
    code_verifier: codeVerifier,
    scope: 'openid profile email offline_access User.Read Mail.Read MailboxSettings.Read',
  })
  if (env.MICROSOFT_CLIENT_SECRET) body.set('client_secret', env.MICROSOFT_CLIENT_SECRET)
  return tokenRequest(env, body)
}

type RefreshAttempt = {
  tenantId?: string
  scope?: string
  url?: string
}

async function refreshWithAttempts(env: Env, clientId: string, refreshToken: string, attempts: RefreshAttempt[]): Promise<GraphTokenSet> {
  let lastError: unknown

  for (const attempt of attempts) {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    })
    if (attempt.scope) body.set('scope', attempt.scope)
    if (!attempt.url && env.MICROSOFT_CLIENT_SECRET && clientId === env.MICROSOFT_CLIENT_ID) body.set('client_secret', env.MICROSOFT_CLIENT_SECRET)

    try {
      return attempt.url
        ? await tokenRequestUrl(attempt.url, body)
        : await tokenRequest(env, body, attempt.tenantId)
    } catch (error) {
      lastError = error
    }
  }

  throw lastError instanceof Error ? lastError : new Error('刷新令牌失败')
}

function tenantScopeAttempts(env: Env, scopes: string[]): RefreshAttempt[] {
  return tokenTenants(env).flatMap((tenantId) => scopes.map((scope) => ({ tenantId, scope })))
}

export async function refreshImportedGraphToken(env: Env, clientId: string, refreshToken: string): Promise<GraphTokenSet> {
  const delegatedScope = 'offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read https://graph.microsoft.com/MailboxSettings.Read'
  return refreshWithAttempts(env, clientId, refreshToken, [
    { tenantId: 'common', scope: delegatedScope },
    { tenantId: 'consumers', scope: delegatedScope },
    { tenantId: 'common', scope: 'https://graph.microsoft.com/.default' },
    { tenantId: 'consumers', scope: 'https://graph.microsoft.com/.default' },
    ...tenantScopeAttempts(env, ['https://graph.microsoft.com/.default']),
  ])
}

export async function refreshImportedImapToken(env: Env, clientId: string, refreshToken: string): Promise<GraphTokenSet> {
  return refreshWithAttempts(env, clientId, refreshToken, [
    { url: LIVE_TOKEN_URL },
    ...tenantScopeAttempts(env, ['']),
    ...tenantScopeAttempts(env, [
      'https://outlook.office.com/IMAP.AccessAsUser.All offline_access',
      'https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access',
      'https://outlook.office365.com/.default',
      'https://ps.outlook.com/.default',
    ]),
  ])
}

export async function refreshImportedToken(env: Env, clientId: string, refreshToken: string): Promise<GraphTokenSet> {
  return refreshImportedGraphToken(env, clientId, refreshToken)
}

async function tokenRequest(env: Env, body: URLSearchParams, tenantId = tenant(env)): Promise<GraphTokenSet> {
  return tokenRequestUrl(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, body)
}

async function tokenRequestUrl(url: string, body: URLSearchParams): Promise<GraphTokenSet> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const json = await response.json() as GraphTokenSet & { error?: string; error_description?: string }
  if (!response.ok || !json.access_token) {
    const message = [json.error, json.error_description].filter(Boolean).join(': ')
    throw new Error(message || 'Microsoft token request failed')
  }
  return json
}

export async function getGraphUser(accessToken: string): Promise<GraphUser> {
  const response = await fetch(`${GRAPH_BASE}/me`, { headers: { authorization: `Bearer ${accessToken}` } })
  const json = await response.json() as GraphUser & { error?: { message?: string } }
  if (!response.ok) throw new Error(json.error?.message || 'Unable to read Microsoft profile')
  return json
}

export function tokenExpiresAt(tokens: GraphTokenSet): string | null {
  if (!tokens.expires_in) return null
  return new Date(Date.now() + tokens.expires_in * 1000).toISOString()
}

export async function decryptAccountRefreshToken(env: Env, account: MailAccount): Promise<string> {
  if (!account.refresh_token_enc) throw new Error('账号没有保存令牌')
  return decryptSecret(account.refresh_token_enc, env.TOKEN_ENCRYPTION_KEY)
}

export async function getAccessToken(env: Env, db: D1Database, account: MailAccount): Promise<string> {
  const refreshToken = await decryptAccountRefreshToken(env, account)
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : 0

  if (account.access_token_enc && account.scope?.includes('graph.microsoft.com') && expiresAt > Date.now() + 120_000) {
    return decryptSecret(account.access_token_enc, env.TOKEN_ENCRYPTION_KEY)
  }

  try {
    const tokens = await refreshImportedGraphToken(env, account.client_id || env.MICROSOFT_CLIENT_ID, refreshToken)
    const accessTokenEnc = await encryptSecret(tokens.access_token, env.TOKEN_ENCRYPTION_KEY)
    const refreshTokenEnc = tokens.refresh_token
      ? await encryptSecret(tokens.refresh_token, env.TOKEN_ENCRYPTION_KEY)
      : undefined
    await updateAccountTokens(db, account.id, {
      accessTokenEnc,
      refreshTokenEnc,
      tokenExpiresAt: tokenExpiresAt(tokens) ?? undefined,
      scope: tokens.scope || 'https://graph.microsoft.com/.default',
      status: 'active',
    })
    return tokens.access_token
  } catch (error) {
    await markAccountStatus(db, account.id, 'reauth_required')
    throw error
  }
}
