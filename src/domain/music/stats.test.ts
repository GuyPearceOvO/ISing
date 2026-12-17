import { describe, expect, it } from 'vitest'
import { PitchHistogram, percentile } from './stats'

describe('percentile', () => {
  it('returns null for an empty list', () => {
    expect(percentile([], 0.5)).toBeNull()
  })
  it('returns the only value for a single-element list', () => {
    expect(percentile([60], 0.05)).toBe(60)
    expect(percentile([60], 0.95)).toBe(60)
  })
  it('interpolates linearly between ranks', () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3)
    expect(percentile([1, 2, 3, 4], 0.5)).toBeCloseTo(2.5, 10)
    expect(percentile([0, 10], 0.25)).toBeCloseTo(2.5, 10)
  })
  it('does not depend on input order and does not mutate it', () => {
    const values = [5, 1, 4, 2, 3]
    expect(percentile(values, 0)).toBe(1)
    expect(percentile(values, 1)).toBe(5)
    expect(values).toEqual([5, 1, 4, 2, 3])
  })
  it('ignores single outliers at the 5% / 95% points of a long list', () => {
    const valuesMidi = [30, ...Array.from({ length: 98 }, (_, i) => 55 + (i % 10)), 90]
    expect(percentile(valuesMidi, 0.05)).toBeGreaterThanOrEqual(55)
    expect(percentile(valuesMidi, 0.95)).toBeLessThanOrEqual(64)
  })
  it('rejects q outside [0, 1]', () => {
    expect(() => percentile([1, 2], -0.1)).toThrow(RangeError)
    expect(() => percentile([1, 2], 1.1)).toThrow(RangeError)
  })
})

describe('PitchHistogram', () => {
  it('returns null when empty and after clear', () => {
    const histogram = new PitchHistogram()
    expect(histogram.percentile(0.5)).toBeNull()
    histogram.add(60)
    histogram.clear()
    expect(histogram.size).toBe(0)
    expect(histogram.percentile(0.5)).toBeNull()
  })
  it('matches the sorted-array percentile within sample spacing + 1 cent', () => {
    // Samples are ~2.7 cents apart; nearest-rank vs linear interpolation may differ by one gap.
    const histogram = new PitchHistogram()
    const valuesMidi = Array.from({ length: 1000 }, (_, i) => 45 + (i * 0.0271) % 30)
    for (const v of valuesMidi) histogram.add(v)
    for (const q of [0, 0.05, 0.5, 0.95, 1]) {
      expect(Math.abs((histogram.percentile(q) ?? 0) - (percentile(valuesMidi, q) ?? 0))).toBeLessThan(0.04)
    }
  })
  it('ignores single outliers at 5% / 95%', () => {
    const histogram = new PitchHistogram()
    histogram.add(30)
    histogram.add(90)
    for (let i = 0; i < 98; i++) histogram.add(55 + (i % 10))
    expect(histogram.percentile(0.05)).toBeGreaterThanOrEqual(55)
    expect(histogram.percentile(0.95)).toBeLessThanOrEqual(64)
  })
  it('clamps out-of-range values and skips non-finite ones', () => {
    const histogram = new PitchHistogram()
    histogram.add(-5)
    histogram.add(Number.NaN)
    expect(histogram.size).toBe(1)
    expect(histogram.percentile(0)).toBe(0)
  })
})
