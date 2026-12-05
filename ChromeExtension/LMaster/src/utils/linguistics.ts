/**
 * Linguistic helpers: OpenCC Chinese conversion, Pinyin, Japanese furigana (ja.tsv.gz),
 * and syllable-weighted word timing.
 */

import * as OpenCC from "opencc-js"
import { pinyin } from "pinyin-pro"
import pako from "pako"

let s2tConverter: ((text: string) => string) | null = null
let t2sConverter: ((text: string) => string) | null = null
let jaReadingMap: Map<string, string> | null = null

export function convertChineseText(
  text: string,
  mode: "none" | "s2t" | "t2s"
): string {
  if (mode === "none" || !text) return text
  if (mode === "s2t") {
    if (!s2tConverter) {
      s2tConverter = OpenCC.Converter({ from: "cn", to: "twp" })
    }
    return s2tConverter(text)
  }
  if (!t2sConverter) {
    t2sConverter = OpenCC.Converter({ from: "twp", to: "cn" })
  }
  return t2sConverter(text)
}

export function toPinyinAnnotation(text: string): string {
  return pinyin(text, { toneType: "symbol" })
}

export async function loadJapaneseReadingDict(): Promise<Map<string, string>> {
  if (jaReadingMap) return jaReadingMap
  const map = new Map<string, string>()
  try {
    const url = chrome.runtime.getURL("assets/reading/ja.tsv.gz")
    const resp = await fetch(url)
    if (resp.ok) {
      const buf = new Uint8Array(await resp.arrayBuffer())
      const tsv = pako.ungzip(buf, { to: "string" })
      for (const line of tsv.split("\n")) {
        if (!line) continue
        const [surface, reading] = line.split("\t")
        if (surface && reading) map.set(surface, reading)
      }
    }
  } catch {
    // Optional dictionary; return empty map if not present yet
  }
  jaReadingMap = map
  return map
}

export function computeWordTimings(
  text: string,
  startSec: number,
  endSec: number
): Array<{ word: string; start: number; end: number }> {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const duration = Math.max(0.1, endSec - startSec)
  const weights = words.map((w) => Math.max(1, w.length))
  const totalWeight = weights.reduce((a, b) => a + b, 0)

  let cursor = startSec
  return words.map((word, idx) => {
    const span = (weights[idx] / totalWeight) * duration
    const item = { word, start: cursor, end: cursor + span }
    cursor += span
    return item
  })
}
