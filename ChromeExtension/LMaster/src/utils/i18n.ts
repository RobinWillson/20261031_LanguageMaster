/**
 * Lightweight on-demand i18n loader.
 * Avoids duplicating large locale dictionaries inside every Parcel bundle.
 */

export type SupportedLocale = "en" | "zh_TW" | "zh_CN"

const cache = new Map<SupportedLocale, Record<string, string>>()

export function detectLocale(preferred?: string): SupportedLocale {
  const raw = (preferred || chrome.i18n?.getUILanguage?.() || "en").replace(
    "-",
    "_"
  )
  if (raw.startsWith("zh_TW") || raw.startsWith("zh_HK")) return "zh_TW"
  if (raw.startsWith("zh")) return "zh_CN"
  return "en"
}

export async function loadMessages(
  preferred?: string
): Promise<Record<string, string>> {
  const locale = detectLocale(preferred)
  const hit = cache.get(locale)
  if (hit) return hit

  try {
    const url = chrome.runtime.getURL(`assets/i18n/${locale}.json`)
    const resp = await fetch(url)
    if (resp.ok) {
      const json = (await resp.json()) as Record<string, string>
      cache.set(locale, json)
      return json
    }
  } catch {
    // Fall back to English defaults below
  }

  return {
    appName: "LanguageMaster",
    sidebarTitle: "LanguageMaster Transcript & AI",
    tabTranscript: "Transcript",
    tabAiChat: "AI Summary & Chat",
    tabTools: "Clip & Tools"
  }
}
