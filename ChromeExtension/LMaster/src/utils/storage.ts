/**
 * Typed chrome.storage wrappers using LanguageMaster (lm_*) keys.
 * Persists transient SW state in chrome.storage.session so 30s SW sleep never drops it.
 */

export interface LmUser {
  id: string
  email: string
  name: string
  plan: "free" | "pro"
}

export interface LmAuthState {
  accessToken: string
  refreshToken: string
  user: LmUser | null
  expiresAt: number
}

export interface LmSettings {
  targetLang: string
  bilingualMode: boolean
  showSubtitleOverlay: boolean
  showFurigana: boolean
  showPinyin: boolean
  convertChinese: "none" | "s2t" | "t2s"
  themeMode: "system" | "light" | "dark" | "win98"
  fontFamily: "default" | "OpenDyslexic" | "ArkPixel"
  enableDanmaku: boolean
  enableAutoChapters: boolean
  allowedWebSites: string[]
  enableTelemetry: boolean
}

export interface LmAsrJob {
  jobId: string
  videoId: string
  title: string
  status: "queued" | "processing" | "completed" | "failed"
  createdAt: number
}

export const DEFAULT_SETTINGS: LmSettings = {
  targetLang: "zh-TW",
  bilingualMode: true,
  showSubtitleOverlay: true,
  showFurigana: true,
  showPinyin: false,
  convertChinese: "none",
  themeMode: "system",
  fontFamily: "default",
  enableDanmaku: true,
  enableAutoChapters: true,
  allowedWebSites: [],
  enableTelemetry: false
}

export const STORAGE_KEYS = {
  SETTINGS: "lm_settings",
  AUTH: "lm_auth",
  ASR_JOBS: "lm_asr_jobs",
  PENDING_VIDEO: "lm_pending_video",
  PENDING_PASTE: "lm_pending_paste",
  TRANSLATION_CACHE: "lm_translation_cache",
  INSTALL_DATE: "lm_install_date",
  SESSION_NOTIFY_URLS: "lm_session_notify_urls",
  SESSION_SIGNIN_RETURN: "lm_session_signin_return"
} as const

export async function getSettings(): Promise<LmSettings> {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS)
  return { ...DEFAULT_SETTINGS, ...(res[STORAGE_KEYS.SETTINGS] || {}) }
}

export async function updateSettings(
  patch: Partial<LmSettings>
): Promise<LmSettings> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next })
  return next
}

export async function getAuthState(): Promise<LmAuthState | null> {
  const res = await chrome.storage.local.get(STORAGE_KEYS.AUTH)
  return res[STORAGE_KEYS.AUTH] || null
}

export async function setAuthState(auth: LmAuthState | null): Promise<void> {
  if (!auth) {
    await chrome.storage.local.remove(STORAGE_KEYS.AUTH)
    return
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.AUTH]: auth })
}

export async function getNotifyUrlMap(): Promise<Record<string, string>> {
  const res = await chrome.storage.session.get(STORAGE_KEYS.SESSION_NOTIFY_URLS)
  return res[STORAGE_KEYS.SESSION_NOTIFY_URLS] || {}
}

export async function setNotifyUrl(
  notificationId: string,
  url: string
): Promise<void> {
  const map = await getNotifyUrlMap()
  map[notificationId] = url
  await chrome.storage.session.set({ [STORAGE_KEYS.SESSION_NOTIFY_URLS]: map })
}

export async function popNotifyUrl(
  notificationId: string
): Promise<string | undefined> {
  const map = await getNotifyUrlMap()
  const url = map[notificationId]
  if (url) {
    delete map[notificationId]
    await chrome.storage.session.set({
      [STORAGE_KEYS.SESSION_NOTIFY_URLS]: map
    })
  }
  return url
}
