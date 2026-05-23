import { Hono } from 'hono'
import { checkAdminPassword, requireAdmin } from '../auth/adminAuth'
import { signJwt } from '../auth/jwt'
import { randomId } from '../encoding'
import type { AppContext } from '../types'

export const authRoutes = new Hono<AppContext>()

authRoutes.post('/auth/login', async (c) => {
  const body = await c.req.json<{ password?: string }>().catch((): { password?: string } => ({}))
  if (!body.password || !(await checkAdminPassword(body.password, c.env))) {
    return c.json({ error: '密码错误' }, 401)
  }

  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12
  const sid = randomId(18)
  const token = await signJwt({ sub: 'admin', sid, exp }, c.env.JWT_SECRET)
  await c.env.DB.prepare('INSERT INTO sessions (session_id, expires_at) VALUES (?, ?)')
    .bind(sid, new Date(exp * 1000).toISOString())
    .run()

  return c.json({ token, expiresAt: new Date(exp * 1000).toISOString() })
})

authRoutes.get('/auth/me', requireAdmin, async (c) => {
  return c.json({ user: { id: 'admin', role: 'admin' } })
})

authRoutes.post('/auth/logout', requireAdmin, async (c) => {
  const session = c.get('session')
  await c.env.DB.prepare('DELETE FROM sessions WHERE session_id = ?').bind(session.sid).run()
  return c.json({ ok: true })
})
