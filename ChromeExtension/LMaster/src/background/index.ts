/**
 * LanguageMaster MV3 Background Service Worker.
 * - No persistent in-memory maps for notification URLs (uses chrome.storage.session).
 * - No dev_chat_api_base override in production builds.
 * - On-demand injection for web translation & page tools via activeTab + scripting.
 */

import { devLog, getDevModeConfig, IS_DEV_BUILD, setDevModeConfig } from "~config/devMode"
import { getEndpoints, isAllowedUploadUrl } from "~config/endpoints"
import {
  mockChatStream,
  mockFollowups,
  mockImmersiveTranslate,
  mockSignIn,
  shouldUseMock
} from "~utils/mockApi"
import {
  getAuthState,
  getSettings,
  popNotifyUrl,
  setAuthState,
  setNotifyUrl,
  STORAGE_KEYS,
  type LmAsrJob
} from "~utils/storage"

const POLL_ALARM_NAME = "lm_poll_tick"
const MAX_ASR_JOBS = 20
const MAIN_HOOK_SCRIPT_ID = "lm-youtube-main-hooks"

async function registerMainWorldScripts(): Promise<void> {
  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [MAIN_HOOK_SCRIPT_ID]
    })
    if (existing.length > 0) return
    await chrome.scripting.registerContentScripts([
      {
        id: MAIN_HOOK_SCRIPT_ID,
        matches: ["https://www.youtube.com/*"],
        js: ["assets/main/youtube-main-hooks.js"],
        runAt: "document_start",
        world: "MAIN"
      }
    ])
  } catch (err) {
    devLog("registerMainWorldScripts", err)
  }
}

async function checkYouTubeSiteAccess(): Promise<boolean> {
  const granted = await chrome.permissions.contains({
    origins: ["https://www.youtube.com/*"]
  })
  if (!granted) {
    await chrome.action.setBadgeText({ text: "!" })
    await chrome.action.setBadgeBackgroundColor({ color: "#DC2626" })
    await chrome.notifications.create("lm_site_access_blocked", {
      type: "basic",
      iconUrl: chrome.runtime.getURL("assets/icon.png"),
      title: "LanguageMaster: Site Access Restricted",
      message:
        "Click to restore YouTube site access so bilingual subtitles can load."
    })
  } else {
    const current = await chrome.action.getBadgeText({})
    if (current === "!") {
      await chrome.action.setBadgeText({ text: "" })
    }
  }
  return granted
}

function setupContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "lm-translate-selection",
      title: "LanguageMaster: Translate Selection",
      contexts: ["selection"]
    })
    chrome.contextMenus.create({
      id: "lm-translate-page",
      title: "LanguageMaster: Translate This Page",
      contexts: ["page", "frame"]
    })
  })
}

chrome.runtime.onInstalled.addListener(async (details) => {
  setupContextMenus()
  await registerMainWorldScripts()
  await checkYouTubeSiteAccess()

  const endpoints = getEndpoints()
  await chrome.runtime.setUninstallURL(endpoints.uninstall)

  if (details.reason === "install") {
    await chrome.storage.local.set({ [STORAGE_KEYS.INSTALL_DATE]: Date.now() })
    if (!IS_DEV_BUILD) {
      await chrome.tabs.create({ url: endpoints.onboarding })
    }
  }
})

chrome.runtime.onStartup.addListener(async () => {
  await registerMainWorldScripts()
  await checkYouTubeSiteAccess()
})

chrome.permissions.onAdded.addListener(async () => {
  await checkYouTubeSiteAccess()
})

chrome.permissions.onRemoved.addListener(async () => {
  await checkYouTubeSiteAccess()
})

chrome.notifications.onClicked.addListener(async (notificationId) => {
  await chrome.notifications.clear(notificationId)
  if (notificationId === "lm_site_access_blocked") {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("tabs/fix-access.html")
    })
    return
  }
  const targetUrl = await popNotifyUrl(notificationId)
  if (targetUrl) {
    await chrome.tabs.create({ url: targetUrl })
  }
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return
  if (info.menuItemId === "lm-translate-selection" && info.selectionText) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (selText: string) => {
        ;(window as any).__LM_TRANSLATE_SELECTION_TEXT = selText
      },
      args: [info.selectionText]
    })
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["assets/inject/immersive-translate.js"]
    })
  } else if (info.menuItemId === "lm-translate-page") {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["assets/inject/immersive-translate.js"]
    })
  }
})

// ASR Job Polling via chrome.alarms (survives 30s SW sleep)
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== POLL_ALARM_NAME) return
  const res = await chrome.storage.local.get(STORAGE_KEYS.ASR_JOBS)
  const jobs: LmAsrJob[] = res[STORAGE_KEYS.ASR_JOBS] || []
  if (!jobs.length) {
    await chrome.alarms.clear(POLL_ALARM_NAME)
    return
  }

  const devCfg = await getDevModeConfig()
  const endpoints = getEndpoints(devCfg.customApiBase)
  const useMock = await shouldUseMock()
  const updated: LmAsrJob[] = []
  let hasPending = false

  for (const job of jobs) {
    if (job.status === "completed" || job.status === "failed") {
      updated.push(job)
      continue
    }

    if (useMock) {
      const nextStatus =
        job.status === "queued" ? "processing" : "completed"
      const nextJob: LmAsrJob = { ...job, status: nextStatus }
      updated.push(nextJob)
      if (nextStatus === "completed") {
        const nid = `lm_asr_done_${job.jobId}`
        await setNotifyUrl(
          nid,
          `https://www.youtube.com/watch?v=${encodeURIComponent(job.videoId)}`
        )
        await chrome.notifications.create(nid, {
          type: "basic",
          iconUrl: chrome.runtime.getURL("assets/icon.png"),
          title: "LanguageMaster ASR Complete (Mock)",
          message: `Transcript ready for: ${job.title}`
        })
      } else {
        hasPending = true
      }
      continue
    }

    try {
      const auth = await getAuthState()
      const resp = await fetch(endpoints.asrStatus(job.jobId), {
        headers: auth?.accessToken
          ? { Authorization: `Bearer ${auth.accessToken}` }
          : {}
      })
      if (resp.ok) {
        const data = (await resp.json()) as { status: LmAsrJob["status"] }
        updated.push({ ...job, status: data.status })
        if (data.status === "queued" || data.status === "processing") {
          hasPending = true
        }
      } else {
        updated.push(job)
        hasPending = true
      }
    } catch {
      updated.push(job)
      hasPending = true
    }
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.ASR_JOBS]: updated })
  if (!hasPending) {
    await chrome.alarms.clear(POLL_ALARM_NAME)
  }
})

// Streaming Ports (AI Chat, Follow-ups, Immersive Translate)
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "lm_askAI_chat_stream") {
    port.onMessage.addListener(async (msg: { prompt: string; videoTitle?: string }) => {
      try {
        if (await shouldUseMock()) {
          await mockChatStream(msg.prompt, (chunk) => {
            port.postMessage({ type: "chunk", text: chunk })
          })
          port.postMessage({ type: "done" })
          return
        }

        const devCfg = await getDevModeConfig()
        const endpoints = getEndpoints(devCfg.customApiBase)
        const auth = await getAuthState()
        const resp = await fetch(endpoints.chatStream, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(auth?.accessToken
              ? { Authorization: `Bearer ${auth.accessToken}` }
              : {})
          },
          body: JSON.stringify(msg)
        })

        if (resp.status === 429) {
          port.postMessage({ type: "error", code: "quota_exceeded" })
          return
        }
        if (!resp.ok || !resp.body) {
          port.postMessage({ type: "error", code: `http_${resp.status}` })
          return
        }

        const reader = resp.body.getReader()
        const decoder = new TextDecoder()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          port.postMessage({
            type: "chunk",
            text: decoder.decode(value, { stream: true })
          })
        }
        port.postMessage({ type: "done" })
      } catch (err) {
        port.postMessage({
          type: "error",
          message: err instanceof Error ? err.message : "Stream error"
        })
      }
    })
  } else if (port.name === "lm_immersiveTranslate_stream") {
    port.onMessage.addListener(
      async (msg: {
        items: Array<{ id: string; text: string }>
        targetLang: string
      }) => {
        try {
          if (await shouldUseMock()) {
            await mockImmersiveTranslate(
              msg.items,
              msg.targetLang,
              (translated) => {
                port.postMessage({ type: "item", ...translated })
              }
            )
            port.postMessage({ type: "done" })
            return
          }

          const devCfg = await getDevModeConfig()
          const endpoints = getEndpoints(devCfg.customApiBase)
          const auth = await getAuthState()
          const resp = await fetch(endpoints.immersiveTranslate, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(auth?.user?.id ? { "X-User-Id": auth.user.id } : {})
            },
            body: JSON.stringify(msg)
          })
          if (!resp.ok || !resp.body) {
            port.postMessage({ type: "error", code: `http_${resp.status}` })
            return
          }
          const reader = resp.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ""
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split("\n")
            buffer = lines.pop() || ""
            for (const line of lines) {
              if (!line.trim()) continue
              try {
                const parsed = JSON.parse(line)
                port.postMessage({ type: "item", ...parsed })
              } catch {
                // Skip malformed NDJSON chunk
              }
            }
          }
          port.postMessage({ type: "done" })
        } catch (err) {
          port.postMessage({
            type: "error",
            message: err instanceof Error ? err.message : "Translate error"
          })
        }
      }
    )
  } else if (port.name === "lm_askAI_chat_followups") {
    port.onMessage.addListener(async (msg: { context: string }) => {
      if (await shouldUseMock()) {
        const items = await mockFollowups()
        port.postMessage({ type: "done", items })
        return
      }
      const devCfg = await getDevModeConfig()
      const endpoints = getEndpoints(devCfg.customApiBase)
      const resp = await fetch(endpoints.chatFollowups, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg)
      })
      const items = resp.ok ? await resp.json() : []
      port.postMessage({ type: "done", items })
    })
  }
})

// One-shot internal messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  ;(async () => {
    switch (message?.type) {
      case "LM_OPEN_SIGN_IN": {
        if (await shouldUseMock()) {
          const auth = await mockSignIn()
          sendResponse({ ok: true, auth })
          return
        }
        const devCfg = await getDevModeConfig()
        const endpoints = getEndpoints(devCfg.customApiBase)
        await chrome.tabs.create({ url: endpoints.authLogin })
        sendResponse({ ok: true })
        return
      }

      case "LM_SIGN_OUT": {
        await setAuthState(null)
        sendResponse({ ok: true })
        return
      }

      case "LM_REGISTER_ASR_JOB": {
        const job = message.job as LmAsrJob
        const res = await chrome.storage.local.get(STORAGE_KEYS.ASR_JOBS)
        const jobs: LmAsrJob[] = res[STORAGE_KEYS.ASR_JOBS] || []
        const next = [job, ...jobs.filter((j) => j.jobId !== job.jobId)].slice(
          0,
          MAX_ASR_JOBS
        )
        await chrome.storage.local.set({ [STORAGE_KEYS.ASR_JOBS]: next })
        await chrome.alarms.create(POLL_ALARM_NAME, { periodInMinutes: 0.5 })
        sendResponse({ ok: true })
        return
      }

      case "LM_ARXIV_HTML_URL": {
        const arxivId = String(message.arxivId || "")
        if (!/^[\w.-]+$/.test(arxivId)) {
          sendResponse({ htmlUrl: null })
          return
        }
        const candidate = `https://arxiv.org/html/${arxivId}`
        try {
          const head = await fetch(candidate, { method: "HEAD" })
          sendResponse({ htmlUrl: head.ok ? candidate : null })
        } catch {
          sendResponse({ htmlUrl: null })
        }
        return
      }

      case "LM_STORE_PENDING_VIDEO": {
        const uploadUrl = String(message.uploadUrl || "")
        if (!isAllowedUploadUrl(uploadUrl)) {
          sendResponse({ ok: false, error: "disallowed_upload_host" })
          return
        }
        await chrome.storage.local.set({
          [STORAGE_KEYS.PENDING_VIDEO]: {
            dataUrl: message.dataUrl,
            filename: message.filename || "languagemaster-clip.webm"
          }
        })
        await chrome.tabs.create({ url: uploadUrl })
        sendResponse({ ok: true })
        return
      }

      case "LM_DEV_GET_CONFIG": {
        const config = await getDevModeConfig()
        sendResponse({ ok: true, config, isDevBuild: IS_DEV_BUILD })
        return
      }

      case "LM_DEV_SET_CONFIG": {
        if (!IS_DEV_BUILD) {
          sendResponse({ ok: false, error: "not_dev_build" })
          return
        }
        const next = await setDevModeConfig(message.patch || {})
        devLog("setDevModeConfig", next)
        sendResponse({ ok: true, config: next })
        return
      }

      case "LM_DEV_CLEAR_ALL": {
        if (!IS_DEV_BUILD) {
          sendResponse({ ok: false })
          return
        }
        await chrome.storage.local.clear()
        await chrome.storage.session.clear()
        sendResponse({ ok: true })
        return
      }

      default:
        sendResponse({ ok: false, error: "unknown_message" })
    }
  })()
  return true
})

// External messages strictly from test.com (replaces URL query token scraping)
chrome.runtime.onMessageExternal.addListener(
  (message, sender, sendResponse) => {
    ;(async () => {
      if (message?.type === "LM_AUTH_HANDSHAKE" && message.auth) {
        await setAuthState(message.auth)
        sendResponse({ ok: true })
        return
      }
      if (message?.type === "LM_EXTERNAL_LOGOUT") {
        await setAuthState(null)
        sendResponse({ ok: true })
        return
      }
      if (message?.type === "LM_SYNC_SETTINGS") {
        const settings = await getSettings()
        sendResponse({ ok: true, settings })
        return
      }
      sendResponse({ ok: false })
    })()
    return true
  }
)
