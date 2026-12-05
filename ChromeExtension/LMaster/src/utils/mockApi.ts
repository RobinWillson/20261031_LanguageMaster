/**
 * Dev-Mode Mock API engine for http://test.com/ endpoints.
 * Allows full end-to-end testing of AI chat, immersive translation, auth, and ASR jobs offline.
 */

import { devLog, getDevModeConfig, IS_DEV_BUILD } from "~config/devMode"
import { setAuthState, type LmAuthState } from "~utils/storage"

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export async function shouldUseMock(): Promise<boolean> {
  if (!IS_DEV_BUILD) return false
  const cfg = await getDevModeConfig()
  return cfg.enabled && cfg.useMockApi
}

export async function mockChatStream(
  prompt: string,
  onChunk: (text: string) => void
): Promise<void> {
  const cfg = await getDevModeConfig()
  devLog("mockChatStream", { prompt })
  const reply = [
    "### LanguageMaster Dev-Mode Summary\n\n",
    `Received prompt (${prompt.length} chars) via \`http://test.com/api/chat-stream\` mock.\n\n`,
    "- Key point 1: Bilingual subtitle pipeline verified.\n",
    "- Key point 2: Security guards & session storage active.\n",
    "- Key point 3: Ready for live backend integration."
  ]
  for (const part of reply) {
    await sleep(cfg.simulateLatencyMs)
    onChunk(part)
  }
}

export async function mockFollowups(): Promise<string[]> {
  const cfg = await getDevModeConfig()
  await sleep(cfg.simulateLatencyMs)
  return [
    "Summarize the main arguments in 3 bullets",
    "Extract key vocabulary with explanations",
    "Translate the core conclusion into Traditional Chinese"
  ]
}

export async function mockImmersiveTranslate(
  items: Array<{ id: string; text: string }>,
  targetLang: string,
  onItem: (item: { id: string; translated: string }) => void
): Promise<void> {
  const cfg = await getDevModeConfig()
  devLog("mockImmersiveTranslate", { count: items.length, targetLang })
  for (const item of items) {
    await sleep(Math.min(cfg.simulateLatencyMs, 40))
    onItem({
      id: item.id,
      translated: `[${targetLang} Mock] ${item.text}`
    })
  }
}

export async function mockSignIn(): Promise<LmAuthState> {
  const auth: LmAuthState = {
    accessToken: "lm_dev_mock_access_token",
    refreshToken: "lm_dev_mock_refresh_token",
    expiresAt: Date.now() + 3600_000,
    user: {
      id: "lm-dev-user-001",
      email: "dev@test.com",
      name: "LanguageMaster Dev",
      plan: "pro"
    }
  }
  await setAuthState(auth)
  devLog("mockSignIn", auth.user)
  return auth
}
