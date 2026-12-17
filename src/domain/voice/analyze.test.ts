import { describe, expect, it } from 'vitest'
import { midiToHz } from '../music/pitch'
import {
  STABLE_STD_MAX_CENTS,
  analyzeSustainedNote,
  computeVocalRange,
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
})

describe('analyzeSustainedNote', () => {
  const durationFrames = 5 * 60 // 5 s at 60 fps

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
    const frames = Array.from({ length: durationFrames }, (_, i) => (i % 3 === 0 ? voicedFrame(57, i) : silentFrame(i)))
    const result = analyzeSustainedNote(frames, 57)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.voicedRatio).toBeCloseTo(1 / 3, 1)
      expect(result.isStable).toBe(false)
    }
  })

  it('returns "insufficient-data" (no throw) when every frame is invalid', () => {
    const frames = Array.from({ length: durationFrames }, (_, i) => silentFrame(i))
    expect(analyzeSustainedNote(frames, 57)).toEqual({ ok: false, reason: 'insufficient-data' })
    expect(analyzeSustainedNote([], 57)).toEqual({ ok: false, reason: 'insufficient-data' })
  })
})
