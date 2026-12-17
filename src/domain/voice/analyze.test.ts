import { describe, expect, it } from 'vitest'
import { midiToHz } from '../music/pitch'
import {
  MIN_VOICED_MS,
  STABLE_OFFSET_MAX_CENTS,
  STABLE_STD_MAX_CENTS,
  analyzeSustainedNote,
  analyzeVoiceTest,
  comfortZone,
  computeVocalRange,
  frameIntervalMs,
  referenceNotesMidi,
  voicedDurationMs,
  voicedPitchesMidi,
  type VoiceFrame,
} from './analyze'

const FRAME_MS = 1000 / 60

/** A clear, loud frame at the given pitch. */
function voicedFrame(pitchMidi: number, index: number): VoiceFrame {
  return { tMs: index * FRAME_MS, freqHz: midiToHz(pitchMidi), clarity: 0.95, volumeDb: -20 }
}

/** A frame that fails isVoicedFrame (silence). */
function silentFrame(index: number): VoiceFrame {
  return { tMs: index * FRAME_MS, freqHz: 0, clarity: 0, volumeDb: Number.NEGATIVE_INFINITY }
}

/** Deterministic pseudo-random numbers in [0, 1) so tests are reproducible. */
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/** Evenly spread pitches from lowMidi to highMidi. */
function uniformRange(lowMidi: number, highMidi: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => lowMidi + ((highMidi - lowMidi) * i) / (count - 1))
}

describe('referenceNotesMidi', () => {
  it('takes the semitones at 1/4, 1/2 and 3/4 of the range', () => {
    // E2..C4 (40..64): 46 (A#2), 52 (E3), 58 (A#3)
    expect(referenceNotesMidi({ lowMidi: 40, highMidi: 64 })).toEqual([46, 52, 58])
  })
  it('rounds to the nearest semitone', () => {
    // span 29: 47.25 -> 47, 54.5 -> 55, 61.75 -> 62
    expect(referenceNotesMidi({ lowMidi: 40, highMidi: 69 })).toEqual([47, 55, 62])
  })
  it('stays inside the range, even a very narrow one', () => {
    expect(referenceNotesMidi({ lowMidi: 57, highMidi: 57 })).toEqual([57, 57, 57])
    for (const note of referenceNotesMidi({ lowMidi: 50, highMidi: 52 })) {
      expect(note).toBeGreaterThanOrEqual(50)
      expect(note).toBeLessThanOrEqual(52)
    }
  })
})

describe('frameIntervalMs / voicedDurationMs', () => {
  it('uses the typical gap between frames', () => {
    const frames = Array.from({ length: 61 }, (_, i) => voicedFrame(60, i))
    expect(frameIntervalMs(frames)).toBeCloseTo(FRAME_MS, 6)
    expect(voicedDurationMs(frames)).toBeCloseTo(61 * FRAME_MS, 6)
  })
  it('counts only voiced frames', () => {
    const frames = Array.from({ length: 60 }, (_, i) => (i % 2 === 0 ? voicedFrame(60, i) : silentFrame(i)))
    expect(voicedDurationMs(frames)).toBeCloseTo(30 * FRAME_MS, 6)
  })
  it('is 0 for fewer than two frames', () => {
    expect(frameIntervalMs([])).toBe(0)
    expect(voicedDurationMs([voicedFrame(60, 0)])).toBe(0)
  })
})

describe('voicedPitchesMidi', () => {
  it('keeps only voiced frames, in order, as MIDI', () => {
    const frames = [voicedFrame(60, 0), silentFrame(1), voicedFrame(62, 2)]
    const pitchesMidi = voicedPitchesMidi(frames, { medianWindow: 1 })
    expect(pitchesMidi).toHaveLength(2)
    expect(pitchesMidi[0]).toBeCloseTo(60, 8)
    expect(pitchesMidi[1]).toBeCloseTo(62, 8)
  })
  it('drops low-clarity and quiet frames', () => {
    const frames = [
      { ...voicedFrame(60, 0), clarity: 0.5 },
      { ...voicedFrame(60, 1), volumeDb: -80 },
      voicedFrame(60, 2),
    ]
    expect(voicedPitchesMidi(frames)).toHaveLength(1)
  })
  it('applies a 5-frame median filter by default (spikes removed)', () => {
    const pitches = [57, 57, 57, 69, 57, 57, 57]
    const frames = pitches.map(voicedFrame)
    for (const pitchMidi of voicedPitchesMidi(frames)) expect(pitchMidi).toBeCloseTo(57, 6)
  })
})

describe('computeVocalRange', () => {
  it('MIDI 40-64 evenly spread -> usable range about 41-63', () => {
    const frames = uniformRange(40, 64, 1200).map(voicedFrame)
    const result = computeVocalRange(frames)
    expect(result).toEqual({ ok: true, lowMidi: 41, highMidi: 63, voicedFrameCount: 1200 })
  })

  it('is not affected by 5% wild values (MIDI 90 and 20) mixed in', () => {
    // Pitch changes continuously over time, as when singing; shuffling the order would not be
    // realistic and would also defeat the median filter's purpose.
    const pitches = uniformRange(40, 64, 1200)
    // Every 20th frame (5%) is a wild value, alternating high and low.
    const withOutliers = pitches.map((pitchMidi, i) => (i % 20 === 10 ? (i % 40 === 10 ? 90 : 20) : pitchMidi))
    const result = computeVocalRange(withOutliers.map(voicedFrame))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.lowMidi).toBe(41)
      expect(result.highMidi).toBe(63)
    }
  })

  it('also holds for a realistic glide (low glide then high glide) with spikes', () => {
    const lowGlide = uniformRange(52, 40, 600)
    const highGlide = uniformRange(52, 64, 600)
    const pitches = [...lowGlide, ...highGlide].map((pitchMidi, i) => (i % 20 === 7 ? (i % 40 === 7 ? 90 : 20) : pitchMidi))
    const result = computeVocalRange(pitches.map(voicedFrame))
    expect(result).toMatchObject({ ok: true, lowMidi: 41, highMidi: 63 })
  })

  it('ignores unvoiced frames in between', () => {
    const frames = uniformRange(40, 64, 1200).flatMap((pitchMidi, i) => [voicedFrame(pitchMidi, 2 * i), silentFrame(2 * i + 1)])
    expect(computeVocalRange(frames)).toMatchObject({ ok: true, lowMidi: 41, highMidi: 63 })
  })

  it('returns "insufficient-data" (no throw) when every frame is invalid', () => {
    const frames = Array.from({ length: 600 }, (_, i) => silentFrame(i))
    expect(computeVocalRange(frames)).toEqual({ ok: false, reason: 'insufficient-data' })
    expect(computeVocalRange([])).toEqual({ ok: false, reason: 'insufficient-data' })
  })

  it(`needs at least ${MIN_VOICED_MS} ms of voiced sound`, () => {
    // 10 s of glide, but only 0.9 s of it voiced (54 frames at 60 fps)
    const shortVoiced = Array.from({ length: 600 }, (_, i) => (i < 54 ? voicedFrame(45 + i / 10, i) : silentFrame(i)))
    expect(computeVocalRange(shortVoiced)).toEqual({ ok: false, reason: 'insufficient-data' })
    // 1.1 s voiced is enough
    const enoughVoiced = Array.from({ length: 600 }, (_, i) => (i < 66 ? voicedFrame(45 + i / 10, i) : silentFrame(i)))
    expect(computeVocalRange(enoughVoiced).ok).toBe(true)
  })

  it('measures the minimum in time, so a 30 fps device needs fewer frames', () => {
    // 40 frames at 30 fps = 1.33 s of voiced sound
    const frames = Array.from({ length: 40 }, (_, i) => ({ ...voicedFrame(50 + i / 4, 0), tMs: (i * 1000) / 30 }))
    expect(computeVocalRange(frames).ok).toBe(true)
  })
})

describe('analyzeSustainedNote', () => {
  const durationFrames = 3 * 60 // 3 s sung note at 60 fps

  it('steady MIDI 57 with small noise -> std < 15 cents, mean offset about 0, stable', () => {
    const random = seededRandom(7)
    // +-10 cents uniform noise
    const frames = Array.from({ length: durationFrames }, (_, i) => voicedFrame(57 + (random() - 0.5) * 0.2, i))
    const result = analyzeSustainedNote(frames, 57)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.stdCents).toBeLessThan(15)
      expect(Math.abs(result.meanOffsetCents)).toBeLessThan(2)
      expect(result.voicedRatio).toBe(1)
      expect(result.isStable).toBe(true)
    }
  })

  it('ignores the first 0.5 s (attack / scoop into the note)', () => {
    const frames = Array.from({ length: durationFrames }, (_, i) =>
      voicedFrame(i * FRAME_MS < 500 ? 52 + (i * FRAME_MS) / 100 : 57, i),
    )
    const result = analyzeSustainedNote(frames, 57)
    expect(result).toMatchObject({ ok: true, isStable: true })
    if (result.ok) expect(result.stdCents).toBeLessThan(1)
  })

  it('reports the mean offset from the reference in cents (positive = sharp)', () => {
    const frames = Array.from({ length: durationFrames }, (_, i) => voicedFrame(57.3, i))
    const result = analyzeSustainedNote(frames, 57)
    expect(result.ok && result.meanOffsetCents).toBeCloseTo(30, 6)
    expect(result.ok && result.isStable).toBe(true)
  })

  it(`is not stable when the mean is more than ${STABLE_OFFSET_MAX_CENTS} cents off the reference`, () => {
    const sharp = Array.from({ length: durationFrames }, (_, i) => voicedFrame(57.6, i))
    expect(analyzeSustainedNote(sharp, 57)).toMatchObject({ ok: true, isStable: false })
    const flat = Array.from({ length: durationFrames }, (_, i) => voicedFrame(56.4, i))
    expect(analyzeSustainedNote(flat, 57)).toMatchObject({ ok: true, isStable: false })
    const justInside = Array.from({ length: durationFrames }, (_, i) => voicedFrame(57.49, i))
    expect(analyzeSustainedNote(justInside, 57)).toMatchObject({ ok: true, isStable: true })
  })

  it('is not stable when the pitch wobbles more than the limit', () => {
    // +-1 semitone vibrato-like wobble: std about 70 cents
    const frames = Array.from({ length: durationFrames }, (_, i) => voicedFrame(57 + Math.sin(i / 10), i))
    const result = analyzeSustainedNote(frames, 57)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.stdCents).toBeGreaterThan(STABLE_STD_MAX_CENTS)
      expect(result.isStable).toBe(false)
    }
  })

  it('is not stable when fewer than half of the frames are voiced', () => {
    // 45% voiced: 2.5 s after the trim x 0.45 = 1.125 s, enough data but not stable
    const frames = Array.from({ length: durationFrames }, (_, i) => (i % 20 < 9 ? voicedFrame(57, i) : silentFrame(i)))
    const result = analyzeSustainedNote(frames, 57)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.voicedRatio).toBeCloseTo(0.45, 1)
      expect(result.isStable).toBe(false)
    }
  })

  it(`returns "insufficient-data" with less than ${MIN_VOICED_MS} ms voiced after the trim`, () => {
    // voiced only from 0.5 s to 1.3 s -> 0.8 s
    const frames = Array.from({ length: durationFrames }, (_, i) =>
      i >= 30 && i < 78 ? voicedFrame(57, i) : silentFrame(i),
    )
    expect(analyzeSustainedNote(frames, 57)).toEqual({ ok: false, reason: 'insufficient-data' })
  })

  it('returns "insufficient-data" (no throw) when every frame is invalid', () => {
    const frames = Array.from({ length: durationFrames }, (_, i) => silentFrame(i))
    expect(analyzeSustainedNote(frames, 57)).toEqual({ ok: false, reason: 'insufficient-data' })
    expect(analyzeSustainedNote([], 57)).toEqual({ ok: false, reason: 'insufficient-data' })
  })
})

describe('comfortZone', () => {
  const range = { lowMidi: 40, highMidi: 64 }
  const stable = { ok: true as const, stdCents: 10, meanOffsetCents: 0, voicedRatio: 1, isStable: true }
  const unstable = { ...stable, isStable: false }

  it('spans the stable notes\' references, widened by 2 semitones each side', () => {
    const notes = [
      { referenceMidi: 46, stats: stable },
      { referenceMidi: 52, stats: stable },
      { referenceMidi: 58, stats: stable },
    ]
    expect(comfortZone(range, notes)).toEqual({ lowMidi: 44, highMidi: 60, source: 'sustain' })
  })

  it('uses only the stable notes', () => {
    // A wide range keeps the fallback width (0.5 * 12 = 6) below the stable span (4 + 2 + 2 = 8).
    const wideOk = { lowMidi: 50, highMidi: 62 }
    const notes = [
      { referenceMidi: 52, stats: unstable },
      { referenceMidi: 54, stats: stable },
      { referenceMidi: 58, stats: stable },
      { referenceMidi: 60, stats: { ok: false as const, reason: 'insufficient-data' as const } },
    ]
    expect(comfortZone(wideOk, notes)).toEqual({ lowMidi: 52, highMidi: 60, source: 'sustain' })
  })

  it('is never narrower than the fallback: widens evenly around the stable notes', () => {
    // Fallback 46..58 = 12 semitones. Stable 53 -> 51..55 (4), widened by 4 + 4 -> 47..59.
    const notes = [
      { referenceMidi: 46, stats: unstable },
      { referenceMidi: 53, stats: stable },
    ]
    expect(comfortZone(range, notes)).toEqual({ lowMidi: 47, highMidi: 59, source: 'sustain' })
  })

  it('odd missing width goes to the high side', () => {
    // Range 40..65 -> fallback round(46.25)=46 .. round(58.75)=59 = 13. Stable 52 -> 50..54, missing 9 -> -4 / +5.
    const notes = [{ referenceMidi: 52, stats: stable }]
    expect(comfortZone({ lowMidi: 40, highMidi: 65 }, notes)).toEqual({ lowMidi: 46, highMidi: 59, source: 'sustain' })
  })

  it('shifts a widened zone back inside the usable range', () => {
    // Fallback 46..58 = 12. Stable 41 -> 40..43 (clamped, 3), missing 9 -> 36..48, shifted up to 40..52.
    expect(comfortZone(range, [{ referenceMidi: 41, stats: stable }])).toEqual({
      lowMidi: 40,
      highMidi: 52,
      source: 'sustain',
    })
    // Same at the top: stable 63 -> 61..64 (3), missing 9 -> 57..69, shifted down to 52..64.
    expect(comfortZone(range, [{ referenceMidi: 63, stats: stable }])).toEqual({
      lowMidi: 52,
      highMidi: 64,
      source: 'sustain',
    })
  })

  it('GU\'s phone test: range D#3..C6, only B3 stable', () => {
    // Fallback round(59.25)=59 .. round(75.75)=76 = 17. B3 (59) -> 57..61, missing 13 -> 51..68 (D#3..G#4).
    const notes = [
      { referenceMidi: 59, stats: stable },
      { referenceMidi: 68, stats: unstable },
      { referenceMidi: 76, stats: unstable },
    ]
    expect(comfortZone({ lowMidi: 51, highMidi: 84 }, notes)).toEqual({ lowMidi: 51, highMidi: 68, source: 'sustain' })
  })

  it('never goes outside the usable range', () => {
    const narrow = { lowMidi: 45, highMidi: 50 }
    const notes = [
      { referenceMidi: 46, stats: stable },
      { referenceMidi: 49, stats: stable },
    ]
    expect(comfortZone(narrow, notes)).toEqual({ lowMidi: 45, highMidi: 50, source: 'sustain' })
  })

  it('falls back to the middle half of the usable range when no note is stable', () => {
    // 40 + 0.25 * 24 = 46, 40 + 0.75 * 24 = 58
    const notes = [{ referenceMidi: 52, stats: unstable }]
    expect(comfortZone(range, notes)).toEqual({ lowMidi: 46, highMidi: 58, source: 'range-fallback' })
    expect(comfortZone(range, [])).toEqual({ lowMidi: 46, highMidi: 58, source: 'range-fallback' })
  })

  it('rounds the fallback to semitones (range E2..A4)', () => {
    // 40 + 0.25 * 29 = 47.25 -> 47, 40 + 0.75 * 29 = 61.75 -> 62
    expect(comfortZone({ lowMidi: 40, highMidi: 69 }, [])).toMatchObject({ lowMidi: 47, highMidi: 62 })
  })
})

describe('analyzeVoiceTest', () => {
  const glide = (fromMidi: number, toMidi: number, startIndex: number) =>
    uniformRange(fromMidi, toMidi, 600).map((pitchMidi, i) => voicedFrame(pitchMidi, startIndex + i))
  const glideFrames = [...glide(52, 40, 0), ...glide(52, 64, 600)]
  const note = (pitchMidi: number) => Array.from({ length: 180 }, (_, i) => voicedFrame(pitchMidi, i))

  it('computes range, reference notes, per-note stats and comfort zone', () => {
    // Range 41..63 -> references 47 (41 + 5.5 -> 46.5 -> 47), 52, 58 (57.5 -> 58)
    const result = analyzeVoiceTest({ glideFrames, sustainTakes: [note(47), note(52), note(58)] })
    expect(result.range).toMatchObject({ ok: true, lowMidi: 41, highMidi: 63 })
    expect(result.notes.map((n) => n.referenceMidi)).toEqual([47, 52, 58])
    expect(result.notes.every((n) => n.stats.ok && n.stats.isStable)).toBe(true)
    expect(result.comfort).toEqual({ lowMidi: 45, highMidi: 60, source: 'sustain' })
    expect(result.sustainSkipped).toBe(false)
  })

  it('marks a skipped sustain segment and falls back for the comfort zone', () => {
    const result = analyzeVoiceTest({ glideFrames, sustainTakes: null })
    expect(result.sustainSkipped).toBe(true)
    expect(result.notes).toEqual([])
    expect(result.comfort).toMatchObject({ source: 'range-fallback', lowMidi: 47, highMidi: 58 })
  })

  it('returns insufficient data and no comfort zone when the glides have no usable sound', () => {
    const silent = Array.from({ length: 1200 }, (_, i) => silentFrame(i))
    const result = analyzeVoiceTest({ glideFrames: silent, sustainTakes: null })
    expect(result.range).toEqual({ ok: false, reason: 'insufficient-data' })
    expect(result.comfort).toBeNull()
    expect(result.notes).toEqual([])
  })

  it('is plain JSON (can be stored and read back unchanged)', () => {
    const result = analyzeVoiceTest({ glideFrames, sustainTakes: [note(47), note(52), note(58)] })
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })
})
