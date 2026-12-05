/**
 * LanguageMaster Bilibili Assistant Content Script.
 * Mounts bilingual transcript & AI sidebar on Bilibili video pages.
 */

import type { PlasmoCSConfig } from "plasmo"
import React, { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { loadMessages } from "~utils/i18n"

export const config: PlasmoCSConfig = {
  matches: ["https://www.bilibili.com/video/*"],
  run_at: "document_idle"
}

const BilibiliSidebar: React.FC = () => {
  const [i18n, setI18n] = useState<Record<string, string>>({})
  const [aiReply, setAiReply] = useState<string>("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    loadMessages().then(setI18n)
  }, [])

  const handleSummarize = () => {
    setLoading(true)
    setAiReply("")
    const port = chrome.runtime.connect({ name: "lm_askAI_chat_stream" })
    port.onMessage.addListener((msg) => {
      if (msg.type === "chunk") {
        setAiReply((prev) => prev + msg.text)
      } else if (msg.type === "done" || msg.type === "error") {
        setLoading(false)
        port.disconnect()
      }
    })
    port.postMessage({
      prompt: `Summarize Bilibili video: ${document.title}`,
      videoTitle: document.title
    })
  }

  return (
    <div
      id="lm-bilibili-sidebar"
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "12px",
        marginBottom: "12px",
        background: "#ffffff",
        color: "#0f172a",
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px"
      }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "8px",
          fontWeight: 600
        }}>
        <span>{i18n.sidebarTitle || "LanguageMaster AI"}</span>
        <button
          onClick={handleSummarize}
          disabled={loading}
          style={{
            background: "#2563eb",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            padding: "4px 10px",
            cursor: "pointer",
            fontSize: "12px"
          }}>
          {loading ? "..." : i18n.tabAiChat || "AI Summary"}
        </button>
      </div>
      {aiReply && (
        <pre
          style={{
            whiteSpace: "pre-wrap",
            fontSize: "12px",
            lineHeight: 1.5,
            background: "#f8fafc",
            padding: "8px",
            borderRadius: "8px",
            margin: 0
          }}>
          {aiReply}
        </pre>
      )}
    </div>
  )
}

function mountBilibiliSidebar(): void {
  if (document.getElementById("lm-bilibili-root")) return
  const anchor =
    document.querySelector(".right-container-inner") ||
    document.querySelector("#danmukuBox")
  if (!anchor) return

  const host = document.createElement("div")
  host.id = "lm-bilibili-root"
  anchor.prepend(host)
  createRoot(host).render(<BilibiliSidebar />)
}

mountBilibiliSidebar()
