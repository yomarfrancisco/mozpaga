/**
 * Provider-side cycle binding secret. The signature and the secret never leave the device.
 * Wallets that cannot sign use a recovery code instead.
 */

export const CYCLE_BINDING_MESSAGE = 'PAGA cycle statement secret v1'

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

export async function secretFromPhantomSignature(signature: Uint8Array): Promise<Uint8Array> {
  if (!signature.length) throw new Error('Phantom signature missing')
  return sha256(signature)
}

export function secretFromRecoveryCode(code: string): Uint8Array {
  const hex = String(code || '')
    .trim()
    .toLowerCase()
    .replace(/[^0-9a-f]/g, '')
  if (hex.length !== 64) throw new Error('recovery code must be 32-byte hex')
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export function recoveryCodeFromSecret(secret: Uint8Array): string {
  if (secret.length !== 32) throw new Error('binding secret must be 32 bytes')
  return toHex(secret)
}

export function newRecoverySecret(): Uint8Array {
  const secret = new Uint8Array(32)
  crypto.getRandomValues(secret)
  return secret
}

export async function publicBindingKeyHex(secret: Uint8Array): Promise<string> {
  if (secret.length !== 32) throw new Error('binding secret must be 32 bytes')
  const domain = new TextEncoder().encode('paga.cycle.binding.pub.v1')
  const packed = new Uint8Array(domain.length + 1 + secret.length)
  packed.set(domain, 0)
  packed[domain.length] = 0
  packed.set(secret, domain.length + 1)
  return toHex(await sha256(packed))
}
