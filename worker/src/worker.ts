import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { accountsRoutes } from './routes/accounts'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { importRoutes } from './routes/import'
import { messagesRoutes } from './routes/messages'
import { oauthRoutes } from './routes/oauth'
import { settingsRoutes } from './routes/settings'
import { syncRoutes } from './routes/sync'
import { runScheduledSync } from './scheduled'
import type { AppContext, Env } from './types'

const app = new Hono<AppContext>()

app.use('/api/*', async (c, next) => {
  const origin = c.env.APP_ORIGIN || '*'
  return cors({
    origin,
    allowHeaders: ['authorization', 'content-type'],
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  })(c, next)
})

app.route('/api', healthRoutes)
app.route('/api', authRoutes)
app.route('/api', oauthRoutes)
app.route('/api', accountsRoutes)
app.route('/api', importRoutes)
app.route('/api', messagesRoutes)
app.route('/api', syncRoutes)
app.route('/api', settingsRoutes)

app.notFound((c) => c.json({ error: '接口不存在' }, 404))

app.onError((error, c) => {
  return c.json({ error: error.message || '服务内部错误' }, 500)
})

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledSync(env))
  },
}
