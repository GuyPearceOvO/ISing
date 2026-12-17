import { describe, expect, it } from 'vitest'
import type { FrameReading } from '../music/frame'
import { assessQuality, isTooQuietFrame } from './quality'

const voiced: FrameReading = { freqHz: 220, clarity: 0.97, volumeDb: -25 }
const tooQuiet: FrameReading = { freqHz: 220, clarity: 0.97, volumeDb: -58 }
const silence: FrameReading = { freqHz: 0, clarity: 0.1, volumeDb: -80 }
const hiss: FrameReading = { freqHz: 1500, clarity: 0.4, volumeDb: -45 }

/** `count` frames where the first `hits` are `hit` and the rest are `rest`. */
const mix = (count: number, hits: number, hit: FrameReading, rest: FrameReading) =>
  Array.from({ length: count }, (_, i) => (i < hits ? hit : rest))

describe('isTooQuietFrame', () => {
  it('is a clear pitch that is only too soft', () => {
    expect(isTooQuietFrame(tooQuiet)).toBe(true)
    expect(isTooQuietFrame(voiced)).toBe(false)
    expect(isTooQuietFrame(silence)).toBe(false)
    expect(isTooQuietFrame({ ...tooQuiet, freqHz: 30 })).toBe(false)
    expect(isTooQuietFrame({ ...tooQuiet, freqHz: Number.NaN })).toBe(false)
  })
})

describe('assessQuality', () => {
  it('reports nothing for a good take in a quiet room', () => {
    expect(assessQuality({ singFrames: mix(100, 80, voiced, silence), silentFrames: mix(30, 0, voiced, silence) })).toEqual([])
  })

  it('reports noisy when more than 30% of the silent countdown had a pitch', () => {
    const singFrames = mix(100, 80, voiced, silence)
    expect(assessQuality({ singFrames, silentFrames: mix(100, 31, voiced, silence) })).toEqual(['noisy'])
    expect(assessQuality({ singFrames, silentFrames: mix(100, 30, voiced, silence) })).toEqual([])
    // Unpitched hiss does not count as noise in this sense.
    expect(assessQuality({ singFrames, silentFrames: mix(100, 100, hiss, silence) })).toEqual([])
  })

  it('does not check noise when there was no silent window', () => {
    expect(assessQuality({ singFrames: mix(100, 80, voiced, silence), silentFrames: [] })).toEqual([])
  })

  it('reports quiet when more than 30% of the singing was clear but too soft, instead of sparse', () => {
    const singFrames = [...mix(60, 40, tooQuiet, silence), ...mix(40, 10, voiced, silence)]
    expect(assessQuality({ singFrames, silentFrames: [] })).toEqual(['quiet'])
  })

  it('reports sparse when less than 30% of the singing was usable', () => {
    expect(assessQuality({ singFrames: mix(100, 29, voiced, silence), silentFrames: [] })).toEqual(['sparse'])
    expect(assessQuality({ singFrames: mix(100, 30, voiced, silence), silentFrames: [] })).toEqual([])
  })

  it('treats a take with no frames at all as sparse', () => {
    expect(assessQuality({ singFrames: [], silentFrames: [] })).toEqual(['sparse'])
  })

  it('can report noisy and quiet together', () => {
    expect(
      assessQuality({ singFrames: mix(100, 50, tooQuiet, voiced), silentFrames: mix(10, 5, voiced, silence) }),
    ).toEqual(['noisy', 'quiet'])
  })
})
