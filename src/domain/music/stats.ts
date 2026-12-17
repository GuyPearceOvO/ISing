// Pure statistics helpers.

/**
 * Linear-interpolated percentile (same method as numpy's default "linear").
 * @param q quantile in [0, 1], e.g. 0.05 for the 5th percentile
 * @returns null for an empty list
 */
export function percentile(values: readonly number[], q: number): number | null {
  if (!(q >= 0 && q <= 1)) {
    throw new RangeError(`q must be in [0, 1], got ${q}`)
  }
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const rank = q * (sorted.length - 1)
  const lowIndex = Math.floor(rank)
  const highIndex = Math.ceil(rank)
  const weight = rank - lowIndex
  return sorted[lowIndex] + (sorted[highIndex] - sorted[lowIndex]) * weight
}

/**
 * Running median with an odd window, used to remove isolated pitch spikes (octave jumps, glitches).
 * Near the ends the window shrinks symmetrically, so end points of a glide are kept as they are.
 */
export function medianFilter(values: readonly number[], windowSize: number): number[] {
  if (!Number.isInteger(windowSize) || windowSize < 1 || windowSize % 2 === 0) {
    throw new RangeError(`windowSize must be a positive odd integer, got ${windowSize}`)
  }
  const half = (windowSize - 1) / 2
  return values.map((_, i) => {
    const radius = Math.min(half, i, values.length - 1 - i)
    const window = values.slice(i - radius, i + radius + 1).sort((a, b) => a - b)
    return window[radius]
  })
}

/** Arithmetic mean; null for an empty list. */
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

/** Population standard deviation; null for an empty list. */
export function standardDeviation(values: readonly number[]): number | null {
  const average = mean(values)
  if (average === null) return null
  let sumSquares = 0
  for (const value of values) sumSquares += (value - average) ** 2
  return Math.sqrt(sumSquares / values.length)
}

/** Resolution of PitchHistogram bins. */
const HISTOGRAM_BIN_CENTS = 1
const HISTOGRAM_MAX_MIDI = 128

/**
 * Fixed-size histogram of pitches (1-cent bins over MIDI 0..128) so that percentiles
 * stay O(bins) no matter how long a session runs. Out-of-range values are clamped.
 */
export class PitchHistogram {
  private readonly counts = new Uint32Array((HISTOGRAM_MAX_MIDI * 100) / HISTOGRAM_BIN_CENTS)
  private total = 0

  get size(): number {
    return this.total
  }

  add(pitchMidi: number): void {
    if (!Number.isFinite(pitchMidi)) return
    const bin = Math.round((pitchMidi * 100) / HISTOGRAM_BIN_CENTS)
    this.counts[Math.min(Math.max(bin, 0), this.counts.length - 1)]++
    this.total++
  }

  clear(): void {
    this.counts.fill(0)
    this.total = 0
  }

  /** Nearest-rank percentile in MIDI (1-cent resolution); null when empty. */
  percentile(q: number): number | null {
    if (!(q >= 0 && q <= 1)) {
      throw new RangeError(`q must be in [0, 1], got ${q}`)
    }
    if (this.total === 0) return null
    const targetRank = Math.min(this.total - 1, Math.floor(q * (this.total - 1)))
    let seen = 0
    for (let bin = 0; bin < this.counts.length; bin++) {
      seen += this.counts[bin]
      if (seen > targetRank) return (bin * HISTOGRAM_BIN_CENTS) / 100
    }
    return null
  }
}
