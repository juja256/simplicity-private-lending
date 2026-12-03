// The 64-bit fingerprint that builds before `lk1` keys showed and keyed the sent messages by:
// the first 8 bytes of the BIP340-style tagged hash of the x-only key. Used only to find those
// records and move them to the key itself (`sentMessages.ts`); never shown.
import { bytesToHex, hexToBytes } from '@/utils/hex'

const FINGERPRINT_TAG = 'simplicity-lending/lending-key-fingerprint/v1'

/** The old fingerprint of an x-only key (64 hex characters), 16 hex characters. */
export async function legacyFingerprint(pubkey: string): Promise<string> {
  if (!/^[0-9a-fA-F]{64}$/.test(pubkey)) throw new Error('Expected an x-only key, 64 hex')
  const tag = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(FINGERPRINT_TAG)),
  )
  const data = new Uint8Array(96)
  data.set(tag, 0)
  data.set(tag, 32)
  data.set(hexToBytes(pubkey), 64)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return bytesToHex(hash.subarray(0, 8))
}
