import { Hono } from 'hono'
import type { AppContext } from '../types'

export const healthRoutes = new Hono<AppContext>()

healthRoutes.get('/health', async (c) => {
  let db = true
  try {
    await c.env.DB.prepare('SELECT 1').first()
  } catch {
    db = false
  }

  return c.json({ ok: db, db, version: '0.1.0' })
})
