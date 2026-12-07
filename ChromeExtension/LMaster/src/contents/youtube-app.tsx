/**
 * LanguageMaster YouTube Core App Content Script.
 * - Bilingual subtitle overlay inside #movie_player synced to video.currentTime
 * - Dual subtitle pipeline (MAIN-world XHR/fetch + proactive player captions + IndexedDB)
 * - Automatic batch bilingual translation via lm_immersiveTranslate_stream
 * - SPA navigation tracking (resets & reloads on video change)
 * - Live ASR iframe bridge + Live Danmaku + AI Summary + SmartCrop 9:16 + Long Screenshot
 */

import type { PlasmoCSConfig } from "plasmo"
import React, { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import html2canvas from "html2canvas-pro"
import {
  getCachedTranscript,
  saveCachedTranscript,
  type SubtitleCue,
  type WordTiming
} from "~utils/db"
import { loadMessages } from "~utils/i18n"
import { convertChineseText, smartSegmentCues } from "~utils/linguistics"
import {
  isValidNoncedEvent,
  MSG_SOURCE_ISOLATED,
  MSG_SOURCE_MAIN
} from "~utils/messaging"
import { getSettings, updateSettings, type LmSettings } from "~utils/storage"

export const config: PlasmoCSConfig = {
  matches: ["https://www.youtube.com/*"],
  run_at: "document_idle"
}

const ASR_ORIGIN = chrome.runtime.getURL("").replace(/\/$/, "")
const ASR_SOURCE = "lm-liveasr"

function getVideoId(): string | null {
  return new URLSearchParams(window.location.search).get("v")
}

function getChannelNonce(): string {
  return (
    document.documentElement?.getAttribute("data-lm-channel-nonce") || ""
  )
}

function parseVttTimestamp(ts: string): number {
  const parts = ts.trim().split(":")
  if (parts.length === 3) {
    return (
      parseFloat(parts[0]) * 3600 +
      parseFloat(parts[1]) * 60 +
      parseFloat(parts[2])
    )
  }
  if (parts.length === 2) {
    return parseFloat(parts[0]) * 60 + parseFloat(parts[1])
  }
  return parseFloat(ts) || 0
}

function buildSyntheticWordTimings(
  text: string,
  start: number,
  end: number
): WordTiming[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  const totalDur = Math.max(0.2, end - start)
  const weights = tokens.map((t) => {
    let w = Math.max(1, t.length)
    if (/[.!?。！？]$/.test(t)) w += 1.2
    else if (/[,;:，；：、\u2014]$/.test(t)) w += 0.5
    return w
  })
  const sum = weights.reduce((a, b) => a + b, 0) || tokens.length
  let cursor = start
  return tokens.map((word, idx) => {
    const span = (weights[idx] / sum) * totalDur
    const item = { word, start: cursor, end: cursor + span }
    cursor += span
    return item
  })
}

function parseTimedtextBody(body: string): SubtitleCue[] {
  const trimmed = body.trim()
  if (!trimmed) return []

  // JSON3 format (preserves real tOffsetMs word timings when available)
  if (trimmed.startsWith("{")) {
    try {
      const json = JSON.parse(trimmed)
      const raw = (json.events || [])
        .filter((e: any) => Array.isArray(e.segs))
        .map((e: any) => {
          const tStartMs = Number(e.tStartMs || 0)
          const dDurMs = Number(e.dDurationMs || 2200)
          const start = tStartMs / 1000
          const end = (tStartMs + dDurMs) / 1000

          const rawSegs = (e.segs as any[]).filter(
            (s) => (s.utf8 || "").trim().length > 0
          )
          const text = e.segs
            .map((s: any) => s.utf8 || "")
            .join("")
            .replace(/\s+/g, " ")
            .trim()

          const hasRealOffsets = rawSegs.some((s) => s.tOffsetMs !== undefined)
          let words: WordTiming[]
          if (hasRealOffsets && rawSegs.length > 0) {
            words = rawSegs.map((s, idx) => {
              const wStart = (tStartMs + Number(s.tOffsetMs || 0)) / 1000
              const nextSeg = rawSegs[idx + 1]
              const wEnd = nextSeg
                ? (tStartMs + Number(nextSeg.tOffsetMs || 0)) / 1000
                : end
              return {
                word: String(s.utf8 || "").trim(),
                start: wStart,
                end: Math.max(wEnd, wStart + 0.08)
              }
            })
          } else {
            words = buildSyntheticWordTimings(text, start, end)
          }

          return { start, end, text, words }
        })
        .filter((c: SubtitleCue) => c.text.length > 0)
      return smartSegmentCues(raw)
    } catch {
      return []
    }
  }

  // WebVTT format
  if (trimmed.startsWith("WEBVTT")) {
    const cues: SubtitleCue[] = []
    const blocks = trimmed.split(/\r?\n\r?\n/)
    for (const block of blocks) {
      const lines = block.split(/\r?\n/).filter(Boolean)
      const timeLineIdx = lines.findIndex((l) => l.includes("-->"))
      if (timeLineIdx === -1) continue
      const [rawStart, rawEnd] = lines[timeLineIdx].split("-->")
      const start = parseVttTimestamp(rawStart)
      const end = Math.max(
        parseVttTimestamp((rawEnd || "").split(/\s+/)[0]),
        start + 1
      )
      const text = lines
        .slice(timeLineIdx + 1)
        .join(" ")
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim()
      if (text) {
        cues.push({
          start,
          end,
          text,
          words: buildSyntheticWordTimings(text, start, end)
        })
      }
    }
    return smartSegmentCues(cues)
  }

  // XML timedtext fallback
  if (trimmed.startsWith("<")) {
    try {
      const doc = new DOMParser().parseFromString(trimmed, "text/xml")
      const raw = Array.from(doc.querySelectorAll("text"))
        .map((node) => {
          const start = parseFloat(node.getAttribute("start") || "0")
          const dur = parseFloat(node.getAttribute("dur") || "2.2")
          const end = start + dur
          const text = (node.textContent || "").replace(/\s+/g, " ").trim()
          return {
            start,
            end,
            text,
            words: buildSyntheticWordTimings(text, start, end)
          }
        })
        .filter((c) => c.text.length > 0)
      return smartSegmentCues(raw)
    } catch {
      return []
    }
  }

  return []
}

function pickOriginalCaptionTrack(captionsRenderer: any): any | null {
  const tracks: any[] = captionsRenderer?.captionTracks ?? []
  const audioTracks: any[] = captionsRenderer?.audioTracks ?? []
  if (!tracks.length) return null

  let origLang = ""
  if (audioTracks.length > 0) {
    const origAudio =
      audioTracks.find((a) => /\.4$/.test(a.audioTrackId || "")) ||
      audioTracks[captionsRenderer?.defaultAudioTrackIndex ?? 0]
    if (origAudio?.audioTrackId) {
      origLang = origAudio.audioTrackId.split(".")[0].toLowerCase().split(/[-_]/)[0]
    }
  }

  if (origLang) {
    const manualOrig = tracks.find(
      (t) =>
        t.kind !== "asr" &&
        (t.languageCode || "").toLowerCase().split(/[-_]/)[0] === origLang
    )
    if (manualOrig) return manualOrig

    const asrOrig = tracks.find(
      (t) =>
        t.kind === "asr" &&
        (t.languageCode || "").toLowerCase().split(/[-_]/)[0] === origLang
    )
    if (asrOrig) return asrOrig
  }

  return tracks.find((t) => t.kind !== "asr") || tracks[0]
}

async function fetchCaptionsViaAndroidPlayer(
  videoId: string
): Promise<SubtitleCue[]> {
  try {
    const resp = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-YouTube-Client-Name": "3",
          "X-YouTube-Client-Version": "21.02.35"
        },
        body: JSON.stringify({
          videoId,
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "21.02.35",
              androidSdkVersion: 30,
              userAgent:
                "com.google.android.youtube/21.02.35 (Linux; U; Android 12) gzip",
              osName: "Android",
              osVersion: "12"
            }
          }
        })
      }
    )
    if (!resp.ok) return []
    const data = await resp.json()
    if (data?.playabilityStatus?.status !== "OK") return []

    const track = pickOriginalCaptionTrack(
      data?.captions?.playerCaptionsTracklistRenderer
    )
    if (!track?.baseUrl) return []

    // Try json3 first, then vtt/xml fallback
    for (const fmt of ["json3", "vtt", ""]) {
      const url = new URL(track.baseUrl)
      if (fmt) url.searchParams.set("fmt", fmt)
      const capResp = await fetch(url.toString())
      if (!capResp.ok) continue
      const body = await capResp.text()
      const parsed = parseTimedtextBody(body)
      if (parsed.length > 0) return parsed
    }
    return []
  } catch {
    return []
  }
}

function applyThemeTokens(themeMode: LmSettings["themeMode"]): void {
  const id = "lm-theme-style"
  let style = document.getElementById(id) as HTMLStyleElement | null
  if (themeMode === "system") {
    style?.remove()
    return
  }
  if (!style) {
    style = document.createElement("style")
    style.id = id
    document.head.appendChild(style)
  }
  if (themeMode === "win98") {
    style.textContent = `
      #lm-sidebar-card {
        border: 2px outset #ffffff !important;
        border-radius: 0 !important;
        background: #c0c0c0 !important;
        color: #000000 !important;
        font-family: "MS Sans Serif", Tahoma, sans-serif !important;
      }
      #lm-sidebar-card button {
        border: 2px outset #ffffff;
        background: #dfdfdf;
        color: #000000;
        border-radius: 0;
      }
    `
  } else if (themeMode === "dark") {
    style.textContent = `
      #lm-sidebar-card {
        background: oklch(0.2 0.02 250) !important;
        color: oklch(0.95 0.01 250) !important;
        border-color: oklch(0.32 0.03 250) !important;
      }
    `
  } else {
    style.textContent = `
      #lm-sidebar-card {
        background: oklch(0.99 0.005 250) !important;
        color: oklch(0.18 0.02 250) !important;
      }
    `
  }
}

let lmShowSubtitleOverlay = true

function syncLmControlBarUI(enabled: boolean): void {
  const bar = document.querySelector<HTMLElement>("#lm-control-container .lm-control-bar")
  const dot = document.querySelector<HTMLElement>("#lm-control-container .lm-control-dot")
  const container = document.getElementById("lm-control-container")
  if (!bar || !container) return
  container.title = enabled
    ? "LanguageMaster 雙語字幕：開啟 (點擊關閉)"
    : "LanguageMaster 雙語字幕：關閉 (點擊開啟)"
  bar.style.background = enabled
    ? "rgba(37, 99, 235, 0.9)"
    : "rgba(100, 116, 139, 0.55)"
  bar.style.opacity = enabled ? "1" : "0.75"
  if (dot) {
    dot.style.background = enabled ? "#4ade80" : "#cbd5e1"
  }
}

function mountLmControlBar(): void {
  const rightControls = document.querySelector(".ytp-right-controls")
  if (!rightControls || document.getElementById("lm-control-container")) return

  const container = document.createElement("div")
  container.id = "lm-control-container"
  container.className = "lm-control-container"
  container.style.cssText =
    "display:inline-flex;align-items:center;width:fit-content;height:100%;min-height:30px;pointer-events:auto;position:relative;vertical-align:top;"

  const bar = document.createElement("div")
  bar.className = "lm-control-bar"
  bar.style.cssText =
    "display:inline-flex;align-items:center;gap:5px;border-radius:20px;height:24px;margin:0 6px;padding:0 10px;cursor:pointer;font-family:system-ui,sans-serif;font-size:11px;font-weight:700;color:#ffffff;user-select:none;transition:background 0.15s ease;"

  const dot = document.createElement("span")
  dot.className = "lm-control-dot"
  dot.style.cssText =
    "width:7px;height:7px;border-radius:50%;display:inline-block;background:#4ade80;"

  const label = document.createElement("span")
  label.textContent = "LM"

  bar.appendChild(dot)
  bar.appendChild(label)
  container.appendChild(bar)

  bar.addEventListener("click", (e) => {
    e.stopPropagation()
    lmShowSubtitleOverlay = !lmShowSubtitleOverlay
    syncLmControlBarUI(lmShowSubtitleOverlay)
    updateSettings({ showSubtitleOverlay: lmShowSubtitleOverlay }).catch(() => {})
  })

  rightControls.insertBefore(container, rightControls.firstChild)
  syncLmControlBarUI(lmShowSubtitleOverlay)
}

getSettings()
  .then((s) => {
    lmShowSubtitleOverlay = s.showSubtitleOverlay !== false
    syncLmControlBarUI(lmShowSubtitleOverlay)
  })
  .catch(() => {})

window.addEventListener("yt-navigate-finish", () => {
  setTimeout(mountLmControlBar, 400)
})
window.setInterval(mountLmControlBar, 1500)
mountLmControlBar()

function renderSubtitleOverlay(
  cue: SubtitleCue | null,
  currentTime: number
): void {
  const player = document.getElementById("movie_player")
  if (!player) return

  let overlay = document.getElementById("lm-subtitle-overlay")
  if (!lmShowSubtitleOverlay || !cue) {
    if (overlay) overlay.style.display = "none"
    return
  }

  if (!overlay) {
    overlay = document.createElement("div")
    overlay.id = "lm-subtitle-overlay"
    overlay.style.cssText =
      "position:absolute;bottom:68px;left:50%;transform:translateX(-50%);z-index:60;pointer-events:none;text-align:center;max-width:82%;padding:6px 14px;border-radius:8px;background:rgba(15,23,42,0.82);color:#ffffff;font-family:system-ui,sans-serif;line-height:1.45;box-shadow:0 4px 12px rgba(0,0,0,0.35);"
    player.appendChild(overlay)
  }

  overlay.style.display = "block"
  overlay.innerHTML = ""

  const origDiv = document.createElement("div")
  origDiv.style.cssText = "font-size:18px;font-weight:600;"

  const words =
    cue.words && cue.words.length > 0
      ? cue.words
      : buildSyntheticWordTimings(cue.text, cue.start, cue.end)

  if (words.length > 0) {
    words.forEach((w, idx) => {
      const span = document.createElement("span")
      const isActive = currentTime >= w.start && currentTime < w.end
      const isSpoken = currentTime >= w.end
      span.textContent = idx < words.length - 1 ? `${w.word} ` : w.word
      if (isActive) {
        span.style.cssText =
          "color:#38bdf8;font-weight:700;text-shadow:0 0 10px rgba(56,189,248,0.45);transition:color 0.08s linear;"
      } else if (isSpoken) {
        span.style.cssText = "color:#ffffff;transition:color 0.08s linear;"
      } else {
        span.style.cssText =
          "color:rgba(255,255,255,0.78);transition:color 0.08s linear;"
      }
      origDiv.appendChild(span)
    })
  } else {
    origDiv.textContent = cue.text
  }

  overlay.appendChild(origDiv)

  if (cue.translation) {
    const transDiv = document.createElement("div")
    transDiv.style.cssText = "font-size:15px;color:#e2e8f0;margin-top:3px;"
    transDiv.textContent = cue.translation
    overlay.appendChild(transDiv)
  }
}

function spawnDanmaku(text: string): void {
  const player = document.getElementById("movie_player")
  if (!player || !text) return

  let layer = document.getElementById("lm-danmaku-layer")
  if (!layer) {
    layer = document.createElement("div")
    layer.id = "lm-danmaku-layer"
    layer.style.cssText =
      "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:55;"
    player.appendChild(layer)
  }

  const item = document.createElement("div")
  const topPct = 10 + Math.floor(Math.random() * 55)
  item.textContent = text
  item.style.cssText = `position:absolute;top:${topPct}%;left:100%;white-space:nowrap;font-size:16px;font-weight:600;color:#ffffff;text-shadow:1px 1px 3px rgba(0,0,0,0.85);transition:transform 7.5s linear;`
  layer.appendChild(item)

  requestAnimationFrame(() => {
    item.style.transform = `translateX(-${player.clientWidth + item.clientWidth + 60}px)`
  })
  setTimeout(() => item.remove(), 7800)
}

const YouTubeSidebar: React.FC = () => {
  const [tab, setTab] = useState<"transcript" | "ai" | "tools">("transcript")
  const [i18n, setI18n] = useState<Record<string, string>>({})
  const [cues, setCues] = useState<SubtitleCue[]>([])
  const [aiText, setAiText] = useState("")
  const [aiLoading, setAiLoading] = useState(false)
  const [asrActive, setAsrActive] = useState(false)
  const [settings, setSettings] = useState<LmSettings | null>(null)
  const [statusMsg, setStatusMsg] = useState("")
  const [playbackTime, setPlaybackTime] = useState(0)

  const cuesRef = useRef<SubtitleCue[]>([])
  const transcriptListRef = useRef<HTMLDivElement | null>(null)
  const lastScrolledCueRef = useRef<number>(-1)
  const pauseAutoScrollUntilRef = useRef<number>(0)
  const currentVidRef = useRef<string | null>(getVideoId())
  const asrTimerRef = useRef<number | null>(null)
  const asrPendingStartRef = useRef(false)
  const translatingVidRef = useRef<string | null>(null)

  useEffect(() => {
    cuesRef.current = cues
  }, [cues])

  const activeCueIdx = cues.findIndex(
    (c) => playbackTime >= c.start && playbackTime <= c.end
  )

  useEffect(() => {
    if (tab !== "transcript" || activeCueIdx < 0) return
    if (lastScrolledCueRef.current === activeCueIdx) return
    if (Date.now() < pauseAutoScrollUntilRef.current) return

    const listEl = transcriptListRef.current
    if (!listEl) return

    const anchorIdx = Math.max(0, activeCueIdx - 1)
    const anchorEl = listEl.querySelector<HTMLElement>(
      `[data-lm-cue-idx="${anchorIdx}"]`
    )
    if (!anchorEl) return

    lastScrolledCueRef.current = activeCueIdx
    const listRect = listEl.getBoundingClientRect()
    const anchorRect = anchorEl.getBoundingClientRect()
    const targetTop = Math.max(0, listEl.scrollTop + (anchorRect.top - listRect.top))
    listEl.scrollTo({ top: targetTop, behavior: "smooth" })
  }, [activeCueIdx, tab])

  const translateCuesBatch = async (
    videoId: string,
    rawCues: SubtitleCue[],
    targetLang: string
  ) => {
    if (!rawCues.length || translatingVidRef.current === videoId) return
    translatingVidRef.current = videoId
    setStatusMsg(`Translating ${rawCues.length} subtitle lines...`)

    const updated = rawCues.map((c) => ({ ...c }))
    const CHUNK = 25

    for (let offset = 0; offset < updated.length; offset += CHUNK) {
      if (currentVidRef.current !== videoId) return
      const slice = updated.slice(offset, offset + CHUNK)
      const needTranslate = slice
        .map((c, idx) => ({ id: String(offset + idx), text: c.text, has: Boolean(c.translation) }))
        .filter((item) => !item.has)

      if (needTranslate.length === 0) continue

      await new Promise<void>((resolve) => {
        const port = chrome.runtime.connect({
          name: "lm_immersiveTranslate_stream"
        })
        port.onMessage.addListener((msg) => {
          if (msg.type === "item" && msg.id != null && msg.translated) {
            const idx = Number(msg.id)
            if (updated[idx]) {
              updated[idx] = { ...updated[idx], translation: msg.translated }
            }
          } else if (msg.type === "done" || msg.type === "error") {
            port.disconnect()
            resolve()
          }
        })
        port.postMessage({
          items: needTranslate.map(({ id, text }) => ({ id, text })),
          targetLang
        })
      })

      if (currentVidRef.current !== videoId) return
      setCues([...updated])
    }

    await saveCachedTranscript({
      platform: "youtube",
      videoId,
      lang: `v2:${targetLang}`,
      cues: updated
    })
    setStatusMsg(`Ready (${updated.length} bilingual cues)`)
  }

  const loadVideoTranscript = async (videoId: string, targetLang: string) => {
    currentVidRef.current = videoId
    translatingVidRef.current = null
    setCues([])
    setAiText("")
    setStatusMsg("Fetching subtitles...")

    const cached = await getCachedTranscript("youtube", videoId, `v2:${targetLang}`)
    if (cached?.cues?.length) {
      setCues(cached.cues)
      const needsTrans = cached.cues.some((c) => !c.translation)
      if (needsTrans) {
        translateCuesBatch(videoId, cached.cues, targetLang)
      } else {
        setStatusMsg(`Loaded ${cached.cues.length} cached cues`)
      }
      return
    }

    // Path B: Android InnerTube player API (bypasses web PO Token requirement)
    const androidCues = await fetchCaptionsViaAndroidPlayer(videoId)
    if (currentVidRef.current !== videoId) return
    if (androidCues.length > 0) {
      setCues(androidCues)
      translateCuesBatch(videoId, androidCues, targetLang)
      return
    }

    // Path A fallback: request passive/MAIN-world caption fetch
    const nonce = getChannelNonce()
    if (nonce) {
      window.postMessage(
        {
          source: MSG_SOURCE_ISOLATED,
          nonce,
          type: "LM_REQUEST_CAPTIONS"
        },
        window.location.origin
      )
    }
    setStatusMsg("No caption tracks found; try Live ASR.")
  }

  useEffect(() => {
    let activeSettings = settings
    loadMessages().then(setI18n)
    getSettings().then((s) => {
      activeSettings = s
      setSettings(s)
      applyThemeTokens(s.themeMode)
      const vid = getVideoId()
      if (vid) {
        loadVideoTranscript(vid, s.targetLang || "zh-TW")
      }
    })

    // Sync subtitle overlay & word-level highlight at 80ms cadence
    const syncInterval = window.setInterval(() => {
      const video = document.querySelector<HTMLVideoElement>(
        "video.html5-main-video"
      )
      if (!video || cuesRef.current.length === 0) {
        renderSubtitleOverlay(null, 0)
        return
      }
      const now = video.currentTime
      setPlaybackTime(now)
      const active =
        cuesRef.current.find((c) => now >= c.start && now <= c.end) || null
      renderSubtitleOverlay(active, now)
    }, 80)

    const onMessage = async (event: MessageEvent) => {
      // 1. Messages from Live ASR extension iframe
      if (event.origin === ASR_ORIGIN && event.data?.source === ASR_SOURCE) {
        const msg = event.data
        if (msg.type === "status") {
          if (msg.state === "loaded" && asrPendingStartRef.current) {
            asrPendingStartRef.current = false
            const devResp = await chrome.runtime.sendMessage({
              type: "LM_DEV_GET_CONFIG"
            })
            const frame = document.getElementById(
              "lm-liveasr-frame"
            ) as HTMLIFrameElement | null
            frame?.contentWindow?.postMessage(
              {
                source: ASR_SOURCE,
                type: "start",
                devMock: Boolean(devResp?.config?.useMockApi)
              },
              ASR_ORIGIN
            )
          } else if (msg.state === "listening") {
            setStatusMsg(
              msg.device === "dev-mock"
                ? "Live ASR listening (Dev-Mode Mock)"
                : "Live ASR listening (WebGPU)"
            )
          } else if (msg.state === "error") {
            setStatusMsg(`Live ASR error: ${msg.message || msg.kind}`)
            setAsrActive(false)
          } else if (msg.state === "stopped") {
            setStatusMsg("Live ASR stopped")
          }
        } else if (msg.type === "transcript" && Array.isArray(msg.words)) {
          const text = msg.words.map((w: { w: string }) => w.w).join(" ")
          const start = Number(msg.from || 0)
          const end = Math.max(
            start + 2.5,
            Number(msg.heardUntil || start + 2.5)
          )
          const newCue: SubtitleCue = { start, end, text }

          const port = chrome.runtime.connect({
            name: "lm_immersiveTranslate_stream"
          })
          port.onMessage.addListener((tMsg) => {
            if (tMsg.type === "item" && tMsg.translated) {
              newCue.translation = tMsg.translated
              setCues((prev) => [...prev.slice(-199), { ...newCue }])
            } else if (tMsg.type === "done" || tMsg.type === "error") {
              port.disconnect()
            }
          })
          port.postMessage({
            items: [{ id: `asr_${Date.now()}`, text }],
            targetLang: activeSettings?.targetLang || "zh-TW"
          })
          setCues((prev) => [...prev.slice(-199), newCue])
        }
        return
      }

      // 2. Nonced messages from MAIN-world YouTube hooks
      const nonce = getChannelNonce()
      if (
        !nonce ||
        !isValidNoncedEvent(
          event,
          MSG_SOURCE_MAIN,
          nonce,
          window.location.origin
        )
      ) {
        return
      }
      const payload = event.data as { type: string; data?: any }

      if (payload.type === "LM_YT_NAVIGATE") {
        const nextVid = payload.data?.videoId
        if (nextVid && nextVid !== currentVidRef.current) {
          loadVideoTranscript(nextVid, activeSettings?.targetLang || "zh-TW")
        }
        return
      }

      if (payload.type === "LM_TIMEDTEXT_CAPTIONS" && payload.data?.body) {
        const vid = payload.data.videoId || getVideoId()
        if (!vid || vid !== currentVidRef.current) return

        const parsed = parseTimedtextBody(payload.data.body)
        if (parsed.length > 0) {
          setCues(parsed)
          const targetLang = activeSettings?.targetLang || "zh-TW"
          translateCuesBatch(vid, parsed, targetLang)
        }
      } else if (
        payload.type === "LM_LIVE_CHAT_BATCH" &&
        activeSettings?.enableDanmaku !== false
      ) {
        const actions =
          payload.data?.continuationContents?.liveChatContinuation?.actions || []
        for (const act of actions) {
          const runs =
            act?.addChatItemAction?.item?.liveChatTextMessageRenderer?.message
              ?.runs
          if (Array.isArray(runs)) {
            const line = runs.map((r: any) => r.text || "").join("").trim()
            if (line) spawnDanmaku(line)
          }
        }
      }
    }

    window.addEventListener("message", onMessage)
    return () => {
      window.clearInterval(syncInterval)
      window.removeEventListener("message", onMessage)
      if (asrTimerRef.current) window.clearInterval(asrTimerRef.current)
    }
  }, [])

  const runAiSummary = () => {
    setTab("ai")
    setAiLoading(true)
    setAiText("")
    const port = chrome.runtime.connect({ name: "lm_askAI_chat_stream" })
    port.onMessage.addListener((msg) => {
      if (msg.type === "chunk") {
        setAiText((prev) => prev + msg.text)
      } else if (msg.type === "done" || msg.type === "error") {
        setAiLoading(false)
        port.disconnect()
      }
    })
    const snippet = cues
      .slice(0, 40)
      .map((c) => c.text)
      .join(" ")
    port.postMessage({
      prompt: `Summarize video "${document.title}": ${snippet}`,
      videoTitle: document.title
    })
  }

  const toggleLiveAsr = () => {
    const next = !asrActive
    setAsrActive(next)
    document.documentElement.setAttribute(
      "data-lm-asr-active",
      next ? "1" : "0"
    )

    let frame = document.getElementById(
      "lm-liveasr-frame"
    ) as HTMLIFrameElement | null

    if (next) {
      asrPendingStartRef.current = true
      setStatusMsg("Starting Live ASR engine...")
      if (!frame) {
        frame = document.createElement("iframe")
        frame.id = "lm-liveasr-frame"
        frame.src = chrome.runtime.getURL("assets/liveasr/frame.html")
        frame.style.display = "none"
        document.body.appendChild(frame)
      } else {
        asrPendingStartRef.current = false
        chrome.runtime
          .sendMessage({ type: "LM_DEV_GET_CONFIG" })
          .then((devResp) => {
            frame?.contentWindow?.postMessage(
              {
                source: ASR_SOURCE,
                type: "start",
                devMock: Boolean(devResp?.config?.useMockApi)
              },
              ASR_ORIGIN
            )
          })
      }

      if (asrTimerRef.current) window.clearInterval(asrTimerRef.current)
      asrTimerRef.current = window.setInterval(() => {
        const video = document.querySelector<HTMLVideoElement>(
          "video.html5-main-video"
        )
        const targetFrame = document.getElementById(
          "lm-liveasr-frame"
        ) as HTMLIFrameElement | null
        if (!video || video.paused || !targetFrame?.contentWindow) return
        targetFrame.contentWindow.postMessage(
          {
            source: ASR_SOURCE,
            type: "audio",
            t: video.currentTime,
            samples: []
          },
          ASR_ORIGIN
        )
      }, 2200)
    } else {
      asrPendingStartRef.current = false
      if (asrTimerRef.current) {
        window.clearInterval(asrTimerRef.current)
        asrTimerRef.current = null
      }
      frame?.contentWindow?.postMessage(
        { source: ASR_SOURCE, type: "stop" },
        ASR_ORIGIN
      )
      frame?.remove()
      setStatusMsg("Live ASR stopped")
    }
  }

  const handleRefreshCaptions = () => {
    const vid = getVideoId()
    if (vid) {
      loadVideoTranscript(vid, settings?.targetLang || "zh-TW")
    }
  }

  const handleLongScreenshot = async () => {
    const el = document.getElementById("lm-transcript-list")
    if (!el) return
    setStatusMsg("Rendering screenshot...")
    const canvas = await html2canvas(el)
    const link = document.createElement("a")
    link.download = `languagemaster-${getVideoId() || "transcript"}.png`
    link.href = canvas.toDataURL("image/png")
    link.click()
    setStatusMsg("Screenshot exported")
  }

  const handleSmartCropPreview = async () => {
    setStatusMsg("Initializing MediaPipe FaceDetector...")
    try {
      const vision = await import("@mediapipe/tasks-vision")
      const fileset = await vision.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      )
      await vision.FaceDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        minDetectionConfidence: 0.5
      })
      setStatusMsg("MediaPipe 9:16 FaceDetector ready")
    } catch {
      setStatusMsg("MediaPipe fallback: center crop mode")
    }
  }

  return (
    <div
      id="lm-sidebar-card"
      style={{
        border: "1px solid var(--yt-spec-10-percent-layer, #e2e8f0)",
        borderRadius: "12px",
        padding: "12px",
        marginBottom: "16px",
        background: "var(--yt-spec-base-background, #ffffff)",
        color: "var(--yt-spec-text-primary, #0f172a)",
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px"
      }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "10px",
          fontWeight: 600
        }}>
        <span>{i18n.sidebarTitle || "LanguageMaster"}</span>
        <div style={{ display: "flex", gap: "6px" }}>
          <button onClick={() => setTab("transcript")}>
            {i18n.tabTranscript || "Transcript"}
          </button>
          <button onClick={runAiSummary}>
            {i18n.tabAiChat || "AI"}
          </button>
          <button onClick={() => setTab("tools")}>
            {i18n.tabTools || "Tools"}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            fontSize: "11px",
            color: "#2563eb",
            marginBottom: "8px",
            fontWeight: 500,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
          }}>
          <span>{statusMsg}</span>
          <button
            onClick={handleRefreshCaptions}
            style={{ fontSize: "11px", cursor: "pointer" }}>
            Reload
          </button>
        </div>
      )}

      {tab === "transcript" && (
        <div
          id="lm-transcript-list"
          ref={transcriptListRef}
          onWheel={() => {
            pauseAutoScrollUntilRef.current = Date.now() + 4000
          }}
          style={{
            maxHeight: "360px",
            overflowY: "auto",
            position: "relative"
          }}>
          {cues.length === 0 ? (
            <p style={{ opacity: 0.7 }}>
              {i18n.statusNoCaptions ||
                "Waiting for captions or start Live ASR."}
            </p>
          ) : (
            cues.map((cue, idx) => {
              const isCueActive = idx === activeCueIdx
              const words =
                cue.words && cue.words.length > 0
                  ? cue.words
                  : buildSyntheticWordTimings(cue.text, cue.start, cue.end)

              return (
                <div
                  key={idx}
                  data-lm-cue-idx={idx}
                  onClick={() => {
                    pauseAutoScrollUntilRef.current = 0
                    const v = document.querySelector<HTMLVideoElement>(
                      "video.html5-main-video"
                    )
                    if (v) v.currentTime = cue.start
                  }}
                  style={{
                    padding: "7px 8px",
                    borderRadius: "6px",
                    borderLeft: isCueActive
                      ? "3px solid #38bdf8"
                      : "3px solid transparent",
                    background: isCueActive
                      ? "rgba(56, 189, 248, 0.12)"
                      : "transparent",
                    borderBottom: "1px solid rgba(128,128,128,0.15)",
                    cursor: "pointer",
                    transition: "background 0.15s ease"
                  }}>
                  <span
                    style={{ fontSize: "11px", opacity: 0.6, marginRight: 8 }}>
                    {cue.start.toFixed(1)}s
                  </span>
                  <span>
                    {isCueActive && words.length > 0
                      ? words.map((w, wIdx) => {
                          const isWordActive =
                            playbackTime >= w.start && playbackTime < w.end
                          const isWordSpoken = playbackTime >= w.end
                          return (
                            <span
                              key={wIdx}
                              style={
                                isWordActive
                                  ? {
                                      color: "#0284c7",
                                      background: "rgba(56, 189, 248, 0.22)",
                                      borderRadius: "3px",
                                      padding: "0 2px",
                                      fontWeight: 700
                                    }
                                  : {
                                      opacity: isWordSpoken ? 1 : 0.68
                                    }
                              }>
                              {wIdx < words.length - 1 ? `${w.word} ` : w.word}
                            </span>
                          )
                        })
                      : convertChineseText(
                          cue.text,
                          settings?.convertChinese || "none"
                        )}
                  </span>
                  {cue.translation && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: "#2563eb",
                        marginTop: 2
                      }}>
                      {cue.translation}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {tab === "ai" && (
        <pre style={{ whiteSpace: "pre-wrap", fontSize: "12px", lineHeight: 1.5 }}>
          {aiLoading && !aiText ? "Generating summary..." : aiText}
        </pre>
      )}

      {tab === "tools" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <button onClick={toggleLiveAsr}>
            {asrActive
              ? i18n.btnStopAsr || "Stop Live ASR"
              : i18n.btnLiveAsr || "Start Local Live ASR"}
          </button>
          <button onClick={handleSmartCropPreview}>
            {i18n.btnSmartCrop || "9:16 Smart Crop Export"}
          </button>
          <button onClick={handleLongScreenshot}>
            {i18n.btnLongScreenshot || "Long Screenshot"}
          </button>
        </div>
      )}
    </div>
  )
}

function mountYouTubeSidebar(): void {
  if (document.getElementById("lm-sidebar-root")) return
  const secondary = document.querySelector("#secondary-inner")
  if (!secondary) return
  const host = document.createElement("div")
  host.id = "lm-sidebar-root"
  secondary.prepend(host)
  createRoot(host).render(<YouTubeSidebar />)
}

const spaObserver = new MutationObserver(() => {
  if (window.location.pathname === "/watch") {
    mountYouTubeSidebar()
  }
})
spaObserver.observe(document.body, { childList: true, subtree: true })
if (window.location.pathname === "/watch") {
  mountYouTubeSidebar()
}
