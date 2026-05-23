import { Hono } from 'hono'
import { requireAdmin } from '../auth/adminAuth'
import { consumeOAuthState, createPkcePair, saveOAuthState } from '../auth/oauthState'
import { encryptSecret } from '../crypto/tokenCrypto'
import { randomId } from '../encoding'
import { syncInbox } from '../graph/mail'
import { exchangeCode, getGraphUser, microsoftAuthorizeUrl, tokenExpiresAt } from '../graph/oauth'
import { upsertAccount } from '../repositories/accountsRepo'
import type { AppContext } from '../types'

export const oauthRoutes = new Hono<AppContext>()

function safeReturnTo(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/accounts'
  return value
}

oauthRoutes.get('/oauth/microsoft/start', requireAdmin, async (c) => {
  const state = randomId(24)
  const pkce = await createPkcePair()
  const returnTo = safeReturnTo(c.req.query('returnTo'))
  await saveOAuthState(c.env.KV, state, pkce.verifier, returnTo)
  return c.json({ url: microsoftAuthorizeUrl(c.env, state, pkce.challenge) })
})

oauthRoutes.get('/oauth/microsoft/callback', async (c) => {
  const code = c.req.query('code')
  const state = c.req.query('state')
  const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin

  if (!code || !state) return c.redirect(`${origin}/accounts?oauth=missing_parameters`)

  const saved = await consumeOAuthState(c.env.KV, state)
  if (!saved) return c.redirect(`${origin}/accounts?oauth=invalid_state`)

  try {
    const tokens = await exchangeCode(c.env, code, saved.verifier)
    const user = await getGraphUser(tokens.access_token)
    const email = user.mail ?? user.userPrincipalName
    if (!email) throw new Error('Microsoft profile has no email address')

    const accessTokenEnc = await encryptSecret(tokens.access_token, c.env.TOKEN_ENCRYPTION_KEY)
    const refreshTokenEnc = tokens.refresh_token
      ? await encryptSecret(tokens.refresh_token, c.env.TOKEN_ENCRYPTION_KEY)
      : undefined
    const account = await upsertAccount(c.env.DB, {
      email,
      microsoftUserId: user.id,
      displayName: user.displayName,
      clientId: c.env.MICROSOFT_CLIENT_ID,
      accessTokenEnc,
      refreshTokenEnc,
      tokenExpiresAt: tokenExpiresAt(tokens) ?? undefined,
      scope: tokens.scope,
      status: 'active',
    })

    await syncInbox(c.env, c.env.DB, account).catch(() => undefined)
    return c.redirect(`${origin}${safeReturnTo(saved.returnTo)}?oauth=connected`)
  } catch {
    return c.redirect(`${origin}/accounts?oauth=failed`)
  }
})
