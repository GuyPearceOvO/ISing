// Latest voice test result in localStorage (SPEC-02 step 6). Pure-frontend, no login.
import type { VoiceTestResult } from '../../domain/voice/analyze'

/** Versioned key: bump the version if the stored shape changes incompatibly. */
export const LATEST_RESULT_KEY = 'ising.voiceTest.latest.v1'

export interface StoredResult {
  version: 1
  /** When the test finished, ISO 8601. */
  testedAt: string
  result: VoiceTestResult
}

/** Minimal Storage surface, so tests can pass an in-memory fake. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    // Some browsers throw when storage is disabled.
    return null
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Parse and sanity-check a stored value; anything unexpected (old version, corrupt JSON) -> null. */
export function parseStoredResult(raw: string | null): StoredResult | null {
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObject(value) || value.version !== 1 || typeof value.testedAt !== 'string') return null
  if (Number.isNaN(Date.parse(value.testedAt))) return null
  const result = value.result
  if (!isObject(result) || !isObject(result.range) || typeof result.range.ok !== 'boolean') return null
  if (!Array.isArray(result.notes) || typeof result.sustainSkipped !== 'boolean') return null
  if (result.comfort !== null && !isObject(result.comfort)) return null
  return value as unknown as StoredResult
}

/** Save as the latest result. Returns false if storage is unavailable or full (never throws). */
export function saveLatestResult(
  result: VoiceTestResult,
  testedAt: Date = new Date(),
  storage: KeyValueStorage | null = defaultStorage(),
): StoredResult | null {
  const stored: StoredResult = { version: 1, testedAt: testedAt.toISOString(), result }
  if (!storage) return null
  try {
    storage.setItem(LATEST_RESULT_KEY, JSON.stringify(stored))
    return stored
  } catch {
    return null
  }
}

export function loadLatestResult(storage: KeyValueStorage | null = defaultStorage()): StoredResult | null {
  if (!storage) return null
  try {
    return parseStoredResult(storage.getItem(LATEST_RESULT_KEY))
  } catch {
    return null
  }
}
