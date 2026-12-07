/**
 * IndexedDB subtitle cache for LanguageMaster using `idb`.
 */

import { openDB, type IDBPDatabase } from "idb"

export interface WordTiming {
  word: string
  start: number
  end: number
}

export interface SubtitleCue {
  start: number
  end: number
  text: string
  translation?: string
  words?: WordTiming[]
}

export interface CachedTranscript {
  key: string
  platform: "youtube" | "bilibili"
  videoId: string
  lang: string
  cues: SubtitleCue[]
  updatedAt: number
}

const DB_NAME = "lm_subtitles_db"
const STORE_NAME = "transcripts"

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" })
        }
      }
    })
  }
  return dbPromise
}

export async function getCachedTranscript(
  platform: "youtube" | "bilibili",
  videoId: string,
  lang: string
): Promise<CachedTranscript | undefined> {
  const db = await getDb()
  return db.get(STORE_NAME, `${platform}:${videoId}:${lang}`)
}

export async function saveCachedTranscript(
  entry: Omit<CachedTranscript, "key" | "updatedAt">
): Promise<void> {
  const db = await getDb()
  await db.put(STORE_NAME, {
    ...entry,
    key: `${entry.platform}:${entry.videoId}:${entry.lang}`,
    updatedAt: Date.now()
  })
}

export async function clearTranscriptCache(): Promise<void> {
  const db = await getDb()
  await db.clear(STORE_NAME)
}
