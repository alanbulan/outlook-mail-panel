import type { Context, Next } from 'hono'
import { sha256Hex } from '../encoding'
import { verifyJwt } from './jwt'
import type { AppContext } from '../types'

export async function checkAdminPassword(password: string, env: AppContext['Bindings']): Promise<boolean> {
  if (env.ADMIN_PASSWORD_HASH) {
    return await sha256Hex(password) === env.ADMIN_PASSWORD_HASH.toLowerCase()
  }
  if (env.ADMIN_PASSWORD) {
    return password === env.ADMIN_PASSWORD
  }
  return false
}

export async function requireAdmin(c: Context<AppContext>, next: Next) {
  const auth = c.req.header('authorization') ?? ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return c.json({ error: '未登录或登录已过期' }, 401)

  try {
    const claims = await verifyJwt(token, c.env.JWT_SECRET)
    const session = await c.env.DB.prepare('SELECT session_id FROM sessions WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP')
      .bind(claims.sid)
      .first()
    if (!session) return c.json({ error: '未登录或登录已过期' }, 401)
    c.set('session', claims)
    await next()
  } catch {
    return c.json({ error: '未登录或登录已过期' }, 401)
  }
}
