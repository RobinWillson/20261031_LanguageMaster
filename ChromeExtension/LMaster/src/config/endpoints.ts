/**
 * Centralized API and external endpoint configuration for LanguageMaster.
 * All SubKun/legacy domains are removed and routed to http://test.com/ by default.
 * Custom base URL overrides are strictly gated to Dev-Mode builds only.
 */

export const DEFAULT_API_BASE =
  process.env.PLASMO_PUBLIC_API_BASE || "http://test.com"

const ALLOWED_PROD_HOSTS = new Set(["test.com", "www.test.com"])

export interface EndpointSet {
  apiBase: string
  immersiveTranslate: string
  chatStream: string
  chatFollowups: string
  asrStatus: (jobId: string) => string
  settingsSync: string
  authLogin: string
  authRefresh: string
  authCode: string
  authLogout: string
  liveTranscribeCdn: string
  onboarding: string
  uninstall: string
  pricing: string
}

/**
 * Validates an optional Dev-Mode base URL override.
 * In production builds, overrides are ignored completely to prevent token leakage.
 */
export function resolveApiBase(devOverride?: string | null): string {
  const isDevBuild = process.env.PLASMO_PUBLIC_DEV_MODE === "true"
  if (isDevBuild && devOverride) {
    try {
      const parsed = new URL(devOverride)
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin
      }
    } catch {
      // Fallback to default
    }
  }

  const parsedDefault = new URL(DEFAULT_API_BASE)
  if (!isDevBuild && !ALLOWED_PROD_HOSTS.has(parsedDefault.hostname)) {
    return "http://test.com"
  }
  return parsedDefault.origin
}

export function getEndpoints(devOverride?: string | null): EndpointSet {
  const base = resolveApiBase(devOverride)
  return {
    apiBase: base,
    immersiveTranslate: `${base}/api/immersive-translate`,
    chatStream: `${base}/api/chat-stream`,
    chatFollowups: `${base}/api/chat-followups`,
    asrStatus: (jobId: string) =>
      `${base}/api/v2/asr/status/${encodeURIComponent(jobId)}`,
    settingsSync: `${base}/api/settings`,
    authLogin: `${base}/auth/login`,
    authRefresh: `${base}/auth/refresh`,
    authCode: `${base}/auth/authcode`,
    authLogout: `${base}/auth/logout`,
    liveTranscribeCdn: `${base}/live-transcribe/`,
    onboarding: `${base}/onboarding`,
    uninstall: `${base}/uninstall`,
    pricing: `${base}/pricing`
  }
}

export const ALLOWED_UPLOAD_HOSTS = new Set([
  "test.com",
  "www.youtube.com",
  "studio.youtube.com",
  "www.tiktok.com",
  "www.instagram.com",
  "member.bilibili.com"
])

export function isAllowedUploadUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    return (
      (u.protocol === "https:" || u.protocol === "http:") &&
      ALLOWED_UPLOAD_HOSTS.has(u.hostname)
    )
  } catch {
    return false
  }
}
