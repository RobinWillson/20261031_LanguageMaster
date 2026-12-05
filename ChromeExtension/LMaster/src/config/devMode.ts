/**
 * Dev-Mode configuration and mock control helpers.
 * Production builds strip mock handlers via PLASMO_PUBLIC_DEV_MODE === "true".
 */

export const IS_DEV_BUILD = process.env.PLASMO_PUBLIC_DEV_MODE === "true"

export interface DevModeConfig {
  enabled: boolean
  useMockApi: boolean
  customApiBase: string
  verboseLogs: boolean
  simulateLatencyMs: number
}

export const DEFAULT_DEV_CONFIG: DevModeConfig = {
  enabled: IS_DEV_BUILD,
  useMockApi: IS_DEV_BUILD,
  customApiBase: "",
  verboseLogs: IS_DEV_BUILD,
  simulateLatencyMs: 120
}

export async function getDevModeConfig(): Promise<DevModeConfig> {
  if (!IS_DEV_BUILD) {
    return {
      enabled: false,
      useMockApi: false,
      customApiBase: "",
      verboseLogs: false,
      simulateLatencyMs: 0
    }
  }
  const res = await chrome.storage.local.get("lm_dev_config")
  return {
    ...DEFAULT_DEV_CONFIG,
    ...(res.lm_dev_config || {})
  }
}

export async function setDevModeConfig(
  patch: Partial<DevModeConfig>
): Promise<DevModeConfig> {
  const current = await getDevModeConfig()
  const next = { ...current, ...patch }
  await chrome.storage.local.set({ lm_dev_config: next })
  return next
}

export function devLog(scope: string, ...args: unknown[]): void {
  if (!IS_DEV_BUILD) return
  console.debug(`[LanguageMaster:Dev][${scope}]`, ...args)
}
