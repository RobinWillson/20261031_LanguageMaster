/**
 * Secure cross-world & extension messaging helpers.
 * Uses per-page cryptographic nonces so page scripts cannot spoof MAIN<->ISOLATED messages.
 */

export const MSG_SOURCE_MAIN = "lm-main-world"
export const MSG_SOURCE_ISOLATED = "lm-isolated-world"
export const MSG_SOURCE_ASR_IFRAME = "lm-liveasr-iframe"

export function createChannelNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

export interface NoncedPayload<T = unknown> {
  source: string
  nonce: string
  type: string
  data?: T
}

export function isValidNoncedEvent(
  event: MessageEvent,
  expectedSource: string,
  expectedNonce: string,
  expectedOrigin?: string
): boolean {
  if (expectedOrigin && event.origin !== expectedOrigin) return false
  const payload = event.data as Partial<NoncedPayload> | null
  if (!payload || typeof payload !== "object") return false
  return payload.source === expectedSource && payload.nonce === expectedNonce
}
