import { describe, expect, it } from 'vitest'
import {
  centsBetween,
  centsFromNearestSemitone,
  hzToMidi,
  midiToHz,
  midiToNoteName,
} from './pitch'

describe('hzToMidi', () => {
  it('maps A4 = 440 Hz to MIDI 69', () => {
    expect(hzToMidi(440)).toBeCloseTo(69, 10)
  })
  it('maps 261.63 Hz to about MIDI 60 (C4)', () => {
    expect(hzToMidi(261.63)).toBeCloseTo(60, 2)
  })
  it('maps 220 Hz to MIDI 57 (A3)', () => {
    expect(hzToMidi(220)).toBeCloseTo(57, 10)
  })
  it('returns fractional MIDI for detuned input', () => {
    // 445 Hz is about +19.6 cents above A4
    expect(hzToMidi(445)).toBeCloseTo(69.1956, 3)
  })
  it('rejects non-positive or non-finite frequencies', () => {
    expect(() => hzToMidi(0)).toThrow(RangeError)
    expect(() => hzToMidi(-1)).toThrow(RangeError)
    expect(() => hzToMidi(Number.NaN)).toThrow(RangeError)
    expect(() => hzToMidi(Number.POSITIVE_INFINITY)).toThrow(RangeError)
  })
})

describe('midiToHz', () => {
  it('maps MIDI 69 to 440 Hz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 10)
  })
  it('maps MIDI 60 to about 261.63 Hz', () => {
    expect(midiToHz(60)).toBeCloseTo(261.626, 3)
  })
  it('is the inverse of hzToMidi', () => {
    for (const freqHz of [65.41, 110, 196, 329.63, 1046.5]) {
      expect(midiToHz(hzToMidi(freqHz))).toBeCloseTo(freqHz, 8)
    }
  })
})

describe('midiToNoteName', () => {
  it.each([
    [69, 'A4'],
    [57, 'A3'],
    [60, 'C4'],
    [61, 'C#4'],
    [36, 'C2'],
    [84, 'C6'],
    [59, 'B3'],
    [0, 'C-1'],
  ])('MIDI %d -> %s', (pitchMidi, name) => {
    expect(midiToNoteName(pitchMidi)).toBe(name)
  })
  it('rounds to the nearest semitone', () => {
    expect(midiToNoteName(68.6)).toBe('A4')
    expect(midiToNoteName(69.4)).toBe('A4')
    expect(midiToNoteName(59.6)).toBe('C4')
  })
  it('names 440 Hz as A4 and 261.63 Hz as C4', () => {
    expect(midiToNoteName(hzToMidi(440))).toBe('A4')
    expect(midiToNoteName(hzToMidi(261.63))).toBe('C4')
  })
  it('rejects non-finite input', () => {
    expect(() => midiToNoteName(Number.NaN)).toThrow(RangeError)
  })
})

describe('centsBetween', () => {
  it('is 100 cents per semitone', () => {
    expect(centsBetween(60, 61)).toBeCloseTo(100, 10)
    expect(centsBetween(69, 57)).toBeCloseTo(-1200, 10)
  })
  it('is zero for equal pitches', () => {
    expect(centsBetween(64.3, 64.3)).toBe(0)
  })
})

describe('centsFromNearestSemitone', () => {
  it('is 0 for exact semitones', () => {
    expect(centsFromNearestSemitone(69)).toBeCloseTo(0, 10)
  })
  it('is positive when sharp, negative when flat', () => {
    expect(centsFromNearestSemitone(69.2)).toBeCloseTo(20, 8)
    expect(centsFromNearestSemitone(68.7)).toBeCloseTo(-30, 8)
  })
  it('stays within [-50, 50]', () => {
    for (let pitchMidi = 40; pitchMidi < 80; pitchMidi += 0.037) {
      const offCents = centsFromNearestSemitone(pitchMidi)
      expect(offCents).toBeGreaterThanOrEqual(-50)
      expect(offCents).toBeLessThanOrEqual(50)
    }
  })
  it('measures 445 Hz as about +20 cents from A4', () => {
    expect(centsFromNearestSemitone(hzToMidi(445))).toBeCloseTo(19.56, 1)
  })
})
