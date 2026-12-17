import { describe, expect, it } from 'vitest'
import { isVoicedFrame, rmsDb, stickyNoteMidi } from './frame'

describe('rmsDb', () => {
  it('is 0 dBFS for a full-scale square wave', () => {
    expect(rmsDb(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(0, 6)
  })
  it('is about -3 dBFS for a full-scale sine', () => {
    const samples = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000))
    expect(rmsDb(samples)).toBeCloseTo(-3.01, 1)
  })
  it('is -Infinity for silence or empty input', () => {
    expect(rmsDb(new Float32Array(16))).toBe(Number.NEGATIVE_INFINITY)
    expect(rmsDb(new Float32Array(0))).toBe(Number.NEGATIVE_INFINITY)
  })
})

describe('isVoicedFrame', () => {
  const ok = { freqHz: 220, clarity: 0.95, volumeDb: -30 }
  it('accepts a clear, loud enough frame', () => {
    expect(isVoicedFrame(ok)).toBe(true)
  })
  it('rejects low clarity (< 0.9)', () => {
    expect(isVoicedFrame({ ...ok, clarity: 0.89 })).toBe(false)
    expect(isVoicedFrame({ ...ok, clarity: 0.9 })).toBe(true)
  })
  it('rejects quiet frames', () => {
    expect(isVoicedFrame({ ...ok, volumeDb: -70 })).toBe(false)
    expect(isVoicedFrame({ ...ok, volumeDb: Number.NEGATIVE_INFINITY })).toBe(false)
  })
  it('rejects frequencies outside the singing range or invalid', () => {
    expect(isVoicedFrame({ ...ok, freqHz: 20 })).toBe(false)
    expect(isVoicedFrame({ ...ok, freqHz: 5000 })).toBe(false)
    expect(isVoicedFrame({ ...ok, freqHz: Number.NaN })).toBe(false)
  })
})

describe('stickyNoteMidi', () => {
  it('takes the nearest semitone when there is no previous note', () => {
    expect(stickyNoteMidi(null, 69.3)).toBe(69)
    expect(stickyNoteMidi(null, 69.6)).toBe(70)
  })
  it('keeps the previous note near the semitone boundary', () => {
    // 69.55 is nearest to 70, but only 55 cents from 69: inside the hysteresis band
    expect(stickyNoteMidi(69, 69.55)).toBe(69)
    expect(stickyNoteMidi(69, 68.45)).toBe(69)
  })
  it('switches once the pitch is clearly in another semitone', () => {
    expect(stickyNoteMidi(69, 69.7)).toBe(70)
    expect(stickyNoteMidi(69, 68.3)).toBe(68)
    expect(stickyNoteMidi(60, 64.1)).toBe(64)
  })
  it('supports a custom hysteresis width', () => {
    expect(stickyNoteMidi(69, 69.55, 0)).toBe(70)
  })
})
