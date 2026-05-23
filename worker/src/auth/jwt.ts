import { base64UrlToBytes, bytesToBase64Url, randomId, textToBytes } from '../encoding'
import type { SessionClaims } from '../types'

async function importSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', textToBytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function signJwt(claims: Omit<SessionClaims, 'sid'> & { sid?: string }, secret: string): Promise<string> {
  const header = bytesToBase64Url(textToBytes(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payload = bytesToBase64Url(textToBytes(JSON.stringify({ ...claims, sid: claims.sid ?? randomId(18) })))
  const data = `${header}.${payload}`
  const signature = await crypto.subtle.sign('HMAC', await importSigningKey(secret), textToBytes(data))
  return `${data}.${bytesToBase64Url(new Uint8Array(signature))}`
}

export async function verifyJwt(token: string, secret: string): Promise<SessionClaims> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed token')
  const [header, payload, signature] = parts
  const data = `${header}.${payload}`
  const valid = await crypto.subtle.verify(
    'HMAC',
    await importSigningKey(secret),
    base64UrlToBytes(signature),
    textToBytes(data),
  )
  if (!valid) throw new Error('Invalid token')
  const claims = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as SessionClaims
  if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) throw new Error('Expired token')
  return claims
}
