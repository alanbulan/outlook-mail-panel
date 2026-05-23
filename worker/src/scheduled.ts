import { syncInbox } from './graph/mail'
import { getActiveAccounts, markAccountStatus } from './repositories/accountsRepo'
import type { Env } from './types'

export async function runScheduledSync(env: Env): Promise<void> {
  const accounts = await getActiveAccounts(env.DB, 5)

  for (const account of accounts) {
    try {
      await syncInbox(env, env.DB, account)
    } catch {
      await markAccountStatus(env.DB, account.id, 'sync_error')
    }
  }
}
