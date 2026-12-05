/**
 * LanguageMaster Extension Popup.
 * - Uses activeTab + chrome.scripting.executeScript for on-demand web translation
 *   instead of auto-injecting into every http/https website.
 * - Includes Dev-Mode testing controls when PLASMO_PUBLIC_DEV_MODE=true.
 */

import React, { useEffect, useState } from "react"
import { getDevModeConfig, IS_DEV_BUILD, type DevModeConfig } from "~config/devMode"
import { loadMessages } from "~utils/i18n"
import { getAuthState, type LmAuthState } from "~utils/storage"

function injectImmersiveTranslateDOM(targetLang: string): void {
  const MARK = "data-lm-translated"
  const paragraphs = Array.from(
    document.querySelectorAll<HTMLElement>("p, h1, h2, h3, li, blockquote")
  ).filter((el) => !el.hasAttribute(MARK) && (el.innerText || "").trim().length > 8)

  for (const el of paragraphs.slice(0, 40)) {
    el.setAttribute(MARK, "1")
    const badge = document.createElement("div")
    badge.className = "lm-bilingual-block"
    badge.style.cssText =
      "margin-top:4px;padding:4px 8px;border-left:3px solid #2563eb;background:rgba(37,99,235,0.06);font-size:0.92em;color:#1e293b;"
    badge.textContent = `[${targetLang}] ${(el.innerText || "").trim()}`
    el.appendChild(badge)
  }
}

export default function IndexPopup() {
  const [i18n, setI18n] = useState<Record<string, string>>({})
  const [auth, setAuth] = useState<LmAuthState | null>(null)
  const [devCfg, setDevCfg] = useState<DevModeConfig | null>(null)
  const [status, setStatus] = useState("")

  useEffect(() => {
    loadMessages().then(setI18n)
    getAuthState().then(setAuth)
    if (IS_DEV_BUILD) {
      getDevModeConfig().then(setDevCfg)
    }
  }, [])

  const handleTranslateActiveTab = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) return
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: injectImmersiveTranslateDOM,
      args: ["zh-TW"]
    })
    setStatus("Injected on-demand translation")
  }

  const handleSignIn = async () => {
    const resp = await chrome.runtime.sendMessage({ type: "LM_OPEN_SIGN_IN" })
    if (resp?.auth) setAuth(resp.auth)
    setStatus(resp?.auth ? "Signed in (Mock)" : "Opened sign-in tab")
  }

  const handleSignOut = async () => {
    await chrome.runtime.sendMessage({ type: "LM_SIGN_OUT" })
    setAuth(null)
    setStatus("Signed out")
  }

  const handleToggleMock = async () => {
    if (!devCfg) return
    const resp = await chrome.runtime.sendMessage({
      type: "LM_DEV_SET_CONFIG",
      patch: { useMockApi: !devCfg.useMockApi }
    })
    if (resp?.config) setDevCfg(resp.config)
  }

  const handleClearStorage = async () => {
    await chrome.runtime.sendMessage({ type: "LM_DEV_CLEAR_ALL" })
    setAuth(null)
    setStatus("Cleared local & session storage")
  }

  const openDashboardTab = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("tabs/fix-access.html") })
  }

  return (
    <div
      style={{
        width: "320px",
        padding: "16px",
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px",
        color: "#0f172a",
        background: "#ffffff"
      }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px"
        }}>
        <strong style={{ fontSize: "15px" }}>
          {i18n.appName || "LanguageMaster"}
        </strong>
        {IS_DEV_BUILD && (
          <span
            style={{
              background: "#fef3c7",
              color: "#92400e",
              padding: "2px 6px",
              borderRadius: "4px",
              fontSize: "11px",
              fontWeight: 600
            }}>
            DEV MODE
          </span>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <button
          onClick={handleTranslateActiveTab}
          style={{
            padding: "8px 12px",
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: 500
          }}>
          {i18n.btnTranslatePage || "Translate This Page (On-Demand)"}
        </button>

        <button
          onClick={openDashboardTab}
          style={{
            padding: "8px 12px",
            background: "#f1f5f9",
            color: "#0f172a",
            border: "1px solid #cbd5e1",
            borderRadius: "8px",
            cursor: "pointer"
          }}>
          {i18n.btnSettings || "Settings & Site Access"}
        </button>

        {auth?.user ? (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "8px",
              background: "#f8fafc",
              borderRadius: "8px"
            }}>
            <span>{auth.user.email}</span>
            <button onClick={handleSignOut} style={{ cursor: "pointer" }}>
              {i18n.btnSignOut || "Sign Out"}
            </button>
          </div>
        ) : (
          <button
            onClick={handleSignIn}
            style={{
              padding: "8px 12px",
              background: "#0f172a",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer"
            }}>
            {i18n.btnSignIn || "Sign In"}
          </button>
        )}
      </div>

      {IS_DEV_BUILD && devCfg && (
        <div
          style={{
            marginTop: "12px",
            paddingTop: "10px",
            borderTop: "1px dashed #cbd5e1",
            display: "flex",
            flexDirection: "column",
            gap: "6px"
          }}>
          <div style={{ fontSize: "11px", color: "#475569" }}>
            {i18n.statusDevMockActive || "Dev-Mode API: http://test.com/"}
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="checkbox"
              checked={devCfg.useMockApi}
              onChange={handleToggleMock}
            />
            <span>Use Mock API (http://test.com/)</span>
          </label>
          <button
            onClick={handleClearStorage}
            style={{
              padding: "6px",
              background: "#fee2e2",
              color: "#991b1b",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontSize: "12px"
            }}>
            Reset Local & Session Storage
          </button>
        </div>
      )}

      {status && (
        <div style={{ marginTop: "10px", fontSize: "11px", color: "#0369a1" }}>
          {status}
        </div>
      )}
    </div>
  )
}
