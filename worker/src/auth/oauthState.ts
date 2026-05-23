import { bytesToBase64Url, randomId, textToBytes } from '../encoding'

export async function createPkcePair() {
  const verifier = randomId(48)
  const digest = await crypto.subtle.digest('SHA-256', textToBytes(verifier))
  return { verifier, challenge: bytesToBase64Url(new Uint8Array(digest)) }
}

export async function saveOAuthState(kv: KVNamespace, state: string, verifier: string, returnTo = '/accounts') {
  await kv.put(`oauth:${state}`, JSON.stringify({ verifier, returnTo }), { expirationTtl: 600 })
}

export async function consumeOAuthState(kv: KVNamespace, state: string): Promise<{ verifier: string; returnTo: string } | null> {
  const key = `oauth:${state}`
  const value = await kv.get(key)
  if (!value) return null
  await kv.delete(key)
  return JSON.parse(value) as { verifier: string; returnTo: string }
}
