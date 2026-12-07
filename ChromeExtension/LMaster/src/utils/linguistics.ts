/**
 * Linguistic helpers: OpenCC Chinese conversion, Pinyin, Japanese furigana (ja.tsv.gz),
 * and syllable-weighted word timing.
 */

import * as OpenCC from "opencc-js"
import { pinyin } from "pinyin-pro"
import pako from "pako"
import type { SubtitleCue, WordTiming } from "~utils/db"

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

const ABBREVIATIONS = new Set([
  "mr.",
  "mrs.",
  "ms.",
  "dr.",
  "prof.",
  "sr.",
  "jr.",
  "st.",
  "vs.",
  "etc.",
  "e.g.",
  "i.e.",
  "u.s.",
  "u.k.",
  "a.m.",
  "p.m.",
  "no.",
  "fig."
])

function isTerminalWord(word: string): boolean {
  const cleaned = word.trim()
  if (!/[.!?。！？]+["'”’)\]]*$/.test(cleaned)) return false
  const lower = cleaned.toLowerCase().replace(/["'”’)\]]+$/, "")
  if (ABBREVIATIONS.has(lower)) return false
  // Single letter initial (e.g. "J.") or decimal/list number (e.g. "1.")
  if (/^[a-z]\.$/i.test(lower) || /^\d+\.$/.test(lower)) return false
  return true
}

function isClauseBreakWord(word: string): boolean {
  return /[,;:，；：、\u2014]+["'”’)\]]*$/.test(word.trim())
}

/**
 * Re-segments fragmented YouTube caption cues into complete sentences
 * while preserving exact per-word start/end timestamps for karaoke sync.
 */
export function smartSegmentCues(rawCues: SubtitleCue[]): SubtitleCue[] {
  if (!rawCues.length) return []

  // 1. Flatten all cues into a monotonic word stream
  const allWords: WordTiming[] = []
  for (const cue of rawCues) {
    const words =
      cue.words && cue.words.length > 0
        ? cue.words
        : computeWordTimings(cue.text, cue.start, cue.end)

    for (const w of words) {
      const token = w.word.trim()
      if (!token) continue
      const prev = allWords[allWords.length - 1]
      const start = prev ? Math.max(w.start, prev.start) : w.start
      if (prev && prev.end > start) {
        prev.end = Math.max(prev.start + 0.05, start)
      }
      allWords.push({
        word: token,
        start,
        end: Math.max(w.end, start + 0.08)
      })
    }
  }

  if (!allWords.length) return rawCues

  // 2. Group words into complete sentences
  const result: SubtitleCue[] = []
  let buffer: WordTiming[] = []

  const flush = (slice: WordTiming[]) => {
    if (!slice.length) return
    const start = slice[0].start
    const end = Math.max(slice[slice.length - 1].end, start + 0.4)
    result.push({
      start,
      end,
      text: slice.map((w) => w.word).join(" "),
      words: slice
    })
  }

  for (let i = 0; i < allWords.length; i++) {
    const word = allWords[i]
    const next = allWords[i + 1]
    buffer.push(word)

    // Hard boundary: sentence-ending punctuation
    if (isTerminalWord(word.word)) {
      flush(buffer)
      buffer = []
      continue
    }

    // Pause boundary: noticeable silence gap (>= 1.25s) with enough context
    if (next && next.start - word.end >= 1.25 && buffer.length >= 5) {
      flush(buffer)
      buffer = []
      continue
    }

    // Soft length guard: keep subtitles readable when punctuation is missing
    const charLen = buffer.reduce((acc, w) => acc + w.word.length + 1, 0)
    if (buffer.length >= 24 || charLen >= 145) {
      let splitIdx = -1
      for (let j = buffer.length - 1; j >= 8; j--) {
        if (isClauseBreakWord(buffer[j].word)) {
          splitIdx = j
          break
        }
      }
      if (splitIdx !== -1) {
        flush(buffer.slice(0, splitIdx + 1))
        buffer = buffer.slice(splitIdx + 1)
      } else if (buffer.length >= 26 || charLen >= 165) {
        flush(buffer)
        buffer = []
      }
    }
  }

  if (buffer.length > 0) {
    flush(buffer)
  }

  return result
}
