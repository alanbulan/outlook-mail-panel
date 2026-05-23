import { base64UrlToBytes, bytesToBase64Url, bytesToText, textToBytes } from '../encoding'

export type EncryptedSecret = {
  v: 1
  alg: 'AES-GCM'
  iv: string
  ciphertext: string
}

async function importKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest('SHA-256', textToBytes(secret))
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encryptSecret(value: string, secret: string): Promise<string> {
  const iv = new Uint8Array(12)
  crypto.getRandomValues(iv)
  const key = await importKey(secret)
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, textToBytes(value))
  const envelope: EncryptedSecret = {
    v: 1,
    alg: 'AES-GCM',
    iv: bytesToBase64Url(iv),
    ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)),
  }
  return JSON.stringify(envelope)
}

export async function decryptSecret(envelopeText: string, secret: string): Promise<string> {
  const envelope = JSON.parse(envelopeText) as EncryptedSecret
  if (envelope.v !== 1 || envelope.alg !== 'AES-GCM') throw new Error('Unsupported secret envelope')
  const key = await importKey(secret)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlToBytes(envelope.iv) },
    key,
    base64UrlToBytes(envelope.ciphertext),
  )
  return bytesToText(new Uint8Array(plaintext))
}
