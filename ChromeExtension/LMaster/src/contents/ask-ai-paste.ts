/**
 * Auto-pastes pending LanguageMaster AI prompts into Gemini, Claude, or ChatGPT.
 */

import type { PlasmoCSConfig } from "plasmo"
import { STORAGE_KEYS } from "~utils/storage"

export const config: PlasmoCSConfig = {
  matches: [
    "https://gemini.google.com/*",
    "https://claude.ai/*",
    "https://chatgpt.com/*"
  ],
  run_at: "document_idle"
}

const SELECTORS = [
  "div.ql-editor",
  "div.ProseMirror",
  "#prompt-textarea"
]

function findEditor(): HTMLElement | null {
  for (const sel of SELECTORS) {
    const el = document.querySelector<HTMLElement>(sel)
    if (el) return el
  }
  return null
}

function fillEditor(el: HTMLElement, text: string): void {
  el.focus()
  if (el instanceof HTMLTextAreaElement) {
    el.value = text
  } else {
    el.textContent = text
  }
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
}

async function runPaste(): Promise<void> {
  const res = await chrome.storage.local.get(STORAGE_KEYS.PENDING_PASTE)
  const pending = res[STORAGE_KEYS.PENDING_PASTE] as
    | { text: string; createdAt: number }
    | undefined
  if (!pending?.text) return

  // 60s TTL
  if (Date.now() - pending.createdAt > 60_000) {
    await chrome.storage.local.remove(STORAGE_KEYS.PENDING_PASTE)
    return
  }

  const immediate = findEditor()
  if (immediate) {
    fillEditor(immediate, pending.text)
    await chrome.storage.local.remove(STORAGE_KEYS.PENDING_PASTE)
    return
  }

  const observer = new MutationObserver(async () => {
    const target = findEditor()
    if (!target) return
    observer.disconnect()
    fillEditor(target, pending.text)
    await chrome.storage.local.remove(STORAGE_KEYS.PENDING_PASTE)
  })
  observer.observe(document.body, { childList: true, subtree: true })
  setTimeout(() => observer.disconnect(), 10_000)
}

runPaste()
