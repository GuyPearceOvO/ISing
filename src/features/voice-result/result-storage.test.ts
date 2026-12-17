import { describe, expect, it } from 'vitest'
import type { VoiceTestResult } from '../../domain/voice/analyze'
import {
  LATEST_RESULT_KEY,
  loadLatestResult,
  parseStoredResult,
  saveLatestResult,
  type KeyValueStorage,
} from './result-storage'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const result: VoiceTestResult = {
  range: { ok: true, lowMidi: 46, highMidi: 68, voicedFrameCount: 600 },
  notes: [
    { referenceMidi: 52, stats: { ok: true, stdCents: 8, meanOffsetCents: -3, voicedRatio: 0.9, isStable: true } },
    { referenceMidi: 57, stats: { ok: false, reason: 'insufficient-data' } },
  ],
  comfort: { lowMidi: 50, highMidi: 54, source: 'sustain' },
  sustainSkipped: false,
}

describe('result storage', () => {
  it('saves and loads the latest result with its time', () => {
    const storage = memoryStorage()
    const testedAt = new Date('2026-12-17T08:30:00Z')
    expect(saveLatestResult(result, testedAt, storage)).not.toBeNull()
    expect(loadLatestResult(storage)).toEqual({ version: 1, testedAt: '2026-12-17T08:30:00.000Z', result })
  })

  it('overwrites the previous result', () => {
    const storage = memoryStorage()
    saveLatestResult(result, new Date('2026-12-17T08:00:00Z'), storage)
    const newer = { ...result, comfort: { lowMidi: 49, highMidi: 55, source: 'sustain' as const } }
    saveLatestResult(newer, new Date('2026-12-17T09:00:00Z'), storage)
    expect(loadLatestResult(storage)?.result.comfort).toEqual(newer.comfort)
    expect(storage.data.size).toBe(1)
  })

  it('returns null when nothing is stored or storage is unavailable', () => {
    expect(loadLatestResult(memoryStorage())).toBeNull()
    expect(loadLatestResult(null)).toBeNull()
    expect(saveLatestResult(result, new Date(), null)).toBeNull()
  })

  it('never throws when storage is full or blocked', () => {
    const failing: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {},
    }
    expect(saveLatestResult(result, new Date(), failing)).toBeNull()
    expect(loadLatestResult(failing)).toBeNull()
  })

  it('ignores corrupt or unknown data', () => {
    expect(parseStoredResult('not json')).toBeNull()
    expect(parseStoredResult('{}')).toBeNull()
    expect(parseStoredResult(JSON.stringify({ version: 2, testedAt: '2026-12-17T08:00:00Z', result }))).toBeNull()
    expect(parseStoredResult(JSON.stringify({ version: 1, testedAt: 'yesterday', result }))).toBeNull()
    expect(parseStoredResult(JSON.stringify({ version: 1, testedAt: '2026-12-17T08:00:00Z', result: { range: 1 } }))).toBeNull()
  })

  it('uses a versioned key', () => {
    const storage = memoryStorage()
    saveLatestResult(result, new Date(), storage)
    expect([...storage.data.keys()]).toEqual([LATEST_RESULT_KEY])
    expect(LATEST_RESULT_KEY).toMatch(/\.v1$/)
  })
})
