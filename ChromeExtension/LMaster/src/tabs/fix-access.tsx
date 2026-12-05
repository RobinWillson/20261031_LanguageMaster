/**
 * LanguageMaster Full-Tab Permission Recovery, Settings & Dev-Mode Dashboard.
 */

import React, { useEffect, useState } from "react"
import { getDevModeConfig, IS_DEV_BUILD, type DevModeConfig } from "~config/devMode"
import { getEndpoints } from "~config/endpoints"
import { clearTranscriptCache } from "~utils/db"
import { loadMessages } from "~utils/i18n"
import { getSettings, updateSettings, type LmSettings } from "~utils/storage"

export default function FixAccessTab() {
  const [i18n, setI18n] = useState<Record<string, string>>({})
  const [ytGranted, setYtGranted] = useState<boolean>(true)
  const [settings, setSettings] = useState<LmSettings | null>(null)
  const [devCfg, setDevCfg] = useState<DevModeConfig | null>(null)
  const [customUrl, setCustomUrl] = useState("")
  const [msg, setMsg] = useState("")

  useEffect(() => {
    loadMessages().then(setI18n)
    getSettings().then(setSettings)
    chrome.permissions
      .contains({ origins: ["https://www.youtube.com/*"] })
      .then(setYtGranted)

    if (IS_DEV_BUILD) {
      getDevModeConfig().then((cfg) => {
        setDevCfg(cfg)
        setCustomUrl(cfg.customApiBase || "")
      })
    }
  }, [])

  const requestSiteAccess = async () => {
    const ok = await chrome.permissions.request({
      origins: ["https://www.youtube.com/*", "https://www.bilibili.com/*"]
    })
    setYtGranted(ok)
    if (ok) {
      const tabs = await chrome.tabs.query({
        url: ["https://www.youtube.com/*", "https://www.bilibili.com/*"]
      })
      for (const t of tabs) {
        if (t.id) chrome.tabs.reload(t.id)
      }
      setMsg("Site access restored and video tabs reloaded.")
    }
  }

  const saveCustomApiBase = async () => {
    const resp = await chrome.runtime.sendMessage({
      type: "LM_DEV_SET_CONFIG",
      patch: { customApiBase: customUrl.trim() }
    })
    if (resp?.config) {
      setDevCfg(resp.config)
      setMsg(`Dev API base updated: ${getEndpoints(resp.config.customApiBase).apiBase}`)
    }
  }

  return (
    <div
      style={{
        maxWidth: "760px",
        margin: "40px auto",
        padding: "24px",
        fontFamily: "system-ui, sans-serif",
        color: "#0f172a"
      }}>
      <h1 style={{ fontSize: "24px", marginBottom: "8px" }}>
        LanguageMaster Dashboard & Site Access
      </h1>
      <p style={{ color: "#475569", marginBottom: "24px" }}>
        API Base: <code>{getEndpoints(devCfg?.customApiBase).apiBase}</code>
      </p>

      <section
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "16px",
          marginBottom: "20px"
        }}>
        <h2 style={{ fontSize: "16px", marginBottom: "8px" }}>
          {i18n.permBlockedTitle || "YouTube & Bilibili Site Access"}
        </h2>
        <p style={{ marginBottom: "12px", color: "#334155" }}>
          Status: {ytGranted ? "Granted" : "Restricted"}
        </p>
        {!ytGranted && (
          <button
            onClick={requestSiteAccess}
            style={{
              padding: "8px 16px",
              background: "#2563eb",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer"
            }}>
            {i18n.permGrantBtn || "Restore Site Access"}
          </button>
        )}
      </section>

      {settings && (
        <section
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "16px",
            marginBottom: "20px"
          }}>
          <h2 style={{ fontSize: "16px", marginBottom: "12px" }}>
            {i18n.btnSettings || "Preferences"}
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <label>
              <input
                type="checkbox"
                checked={settings.bilingualMode}
                onChange={(e) =>
                  updateSettings({ bilingualMode: e.target.checked }).then(
                    setSettings
                  )
                }
              />{" "}
              Bilingual Subtitles
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showFurigana}
                onChange={(e) =>
                  updateSettings({ showFurigana: e.target.checked }).then(
                    setSettings
                  )
                }
              />{" "}
              Japanese Furigana Reading
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showPinyin}
                onChange={(e) =>
                  updateSettings({ showPinyin: e.target.checked }).then(
                    setSettings
                  )
                }
              />{" "}
              Chinese Pinyin
            </label>
            <button
              onClick={async () => {
                await clearTranscriptCache()
                setMsg("Cleared IndexedDB transcript cache.")
              }}
              style={{ width: "fit-content", padding: "6px 12px" }}>
              Clear IndexedDB Transcript Cache
            </button>
          </div>
        </section>
      )}

      {IS_DEV_BUILD && devCfg && (
        <section
          style={{
            border: "1px dashed #f59e0b",
            background: "#fffbeb",
            borderRadius: "12px",
            padding: "16px"
          }}>
          <h2 style={{ fontSize: "16px", marginBottom: "8px" }}>
            {i18n.btnDevPanel || "Dev-Mode Testing Panel"}
          </h2>
          <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
            <input
              type="text"
              placeholder="http://test.com"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              style={{ flex: 1, padding: "6px 10px" }}
            />
            <button onClick={saveCustomApiBase}>Apply Test Base URL</button>
          </div>
        </section>
      )}

      {msg && (
        <div style={{ marginTop: "16px", color: "#0369a1", fontWeight: 500 }}>
          {msg}
        </div>
      )}
    </div>
  )
}
