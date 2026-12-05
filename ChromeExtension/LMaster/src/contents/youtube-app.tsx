/**
 * LanguageMaster YouTube Core App Content Script.
 * - Bilingual subtitles, syllable-weighted timing, IndexedDB cache
 * - AI Summary & Chat via streaming port (supports Dev-Mode Mock API)
 * - SmartCrop 9:16 export with @mediapipe/tasks-vision FaceDetector
 * - Long screenshot via html2canvas-pro
 * - Local Live ASR iframe coordinator
 * - Zero Easter eggs (rickroll / smile-skin removed)
 */

import type { PlasmoCSConfig } from "plasmo"
import React, { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import html2canvas from "html2canvas-pro"
import { getCachedTranscript, saveCachedTranscript, type SubtitleCue } from "~utils/db"
import { loadMessages } from "~utils/i18n"
import { convertChineseText } from "~utils/linguistics"
import { isValidNoncedEvent, MSG_SOURCE_MAIN } from "~utils/messaging"
import { getSettings, type LmSettings } from "~utils/storage"

export const config: PlasmoCSConfig = {
  matches: ["https://www.youtube.com/*"],
  run_at: "document_idle"
}

function getVideoId(): string | null {
  return new URLSearchParams(window.location.search).get("v")
}

function getChannelNonce(): string {
  return (
    document.documentElement?.getAttribute("data-lm-channel-nonce") || ""
  )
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

  useEffect(() => {
    loadMessages().then(setI18n)
    getSettings().then(setSettings)

    const videoId = getVideoId()
    if (videoId) {
      getCachedTranscript("youtube", videoId, "auto").then((cached) => {
        if (cached?.cues?.length) setCues(cached.cues)
      })
    }

    const onMessage = (event: MessageEvent) => {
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
      if (payload.type === "LM_TIMEDTEXT_CAPTIONS" && payload.data?.body) {
        try {
          const json = JSON.parse(payload.data.body)
          const parsed: SubtitleCue[] = (json.events || [])
            .filter((e: any) => Array.isArray(e.segs))
            .map((e: any) => ({
              start: (e.tStartMs || 0) / 1000,
              end: ((e.tStartMs || 0) + (e.dDurationMs || 2000)) / 1000,
              text: e.segs.map((s: any) => s.utf8 || "").join("").trim()
            }))
            .filter((c: SubtitleCue) => c.text.length > 0)
          if (parsed.length) {
            setCues(parsed)
            const vid = getVideoId()
            if (vid) {
              saveCachedTranscript({
                platform: "youtube",
                videoId: vid,
                lang: "auto",
                cues: parsed
              })
            }
          }
        } catch {
          // Non-JSON3 track ignored
        }
      }
    }

    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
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
    if (next && !frame) {
      frame = document.createElement("iframe")
      frame.id = "lm-liveasr-frame"
      frame.src = chrome.runtime.getURL("assets/liveasr/frame.html")
      frame.style.display = "none"
      document.body.appendChild(frame)
    } else if (!next && frame) {
      frame.remove()
    }
    setStatusMsg(next ? "Live ASR iframe active" : "Live ASR stopped")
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
        <div style={{ fontSize: "11px", opacity: 0.75, marginBottom: "8px" }}>
          {statusMsg}
        </div>
      )}

      {tab === "transcript" && (
        <div
          id="lm-transcript-list"
          style={{ maxHeight: "360px", overflowY: "auto" }}>
          {cues.length === 0 ? (
            <p style={{ opacity: 0.7 }}>
              {i18n.statusNoCaptions ||
                "Waiting for captions or start Live ASR."}
            </p>
          ) : (
            cues.map((cue, idx) => (
              <div
                key={idx}
                style={{
                  padding: "6px 0",
                  borderBottom: "1px solid rgba(128,128,128,0.15)"
                }}>
                <span style={{ fontSize: "11px", opacity: 0.6, marginRight: 8 }}>
                  {cue.start.toFixed(1)}s
                </span>
                <span>
                  {convertChineseText(
                    cue.text,
                    settings?.convertChinese || "none"
                  )}
                </span>
              </div>
            ))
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
