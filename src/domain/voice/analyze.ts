// Voice test analysis (SPEC-02): usable range from glides, stability of sustained notes, comfort zone.
// Pure functions only: frames in, numbers out.
import { isVoicedFrame, type FrameReading } from '../music/frame'
import { hzToMidi } from '../music/pitch'
import { mean, medianFilter, percentile, standardDeviation } from '../music/stats'

/** One analysed audio frame with its capture time. */
export interface VoiceFrame extends FrameReading {
  tMs: number
}

/** Median filter width over consecutive voiced pitches (SPEC-02: 5 frames). */
export const MEDIAN_WINDOW_FRAMES = 5

/** Usable range = 5th..95th percentile of voiced glide pitches (SPEC-02 §3). */
export const RANGE_LOW_Q = 0.05
export const RANGE_HIGH_Q = 0.95

/**
 * Less voiced sound than this (in time, not frames, so 30 fps and 60 fps devices behave the same)
 * -> "insufficient data, please sing again". Applies to the glide frames passed to computeVocalRange
 * and to each sustained note after the trim.
 * 【不确定】1 s is GU's estimate (2026-12-17); tune after real-device tests.
 */
export const MIN_VOICED_MS = 1000

/** Leading part of each sustained note that is ignored (attack / scooping into the pitch). */
export const SUSTAIN_TRIM_MS = 500

/**
 * A sustained note counts as stable when std < 30 cents and >= 50% of frames are voiced (SPEC-02 §3),
 * and its mean is within 50 cents of the reference (added by GU on 2026-12-17, option C).
 * 【不确定】Provisional thresholds; tune with real recordings (vocal-audio-expert).
 */
export const STABLE_STD_MAX_CENTS = 30
export const STABLE_VOICED_RATIO_MIN = 0.5
export const STABLE_OFFSET_MAX_CENTS = 50

/** Comfort zone = stable notes' references widened by this many semitones each side (SPEC-02 §3). */
export const COMFORT_MARGIN_SEMITONES = 2

/** Fallback comfort zone: this part of the usable range, by position (GU chose option B). */
export const COMFORT_FALLBACK_POSITIONS = [0.25, 0.75] as const

export interface InsufficientData {
  ok: false
  reason: 'insufficient-data'
}

const INSUFFICIENT: InsufficientData = { ok: false, reason: 'insufficient-data' }

export interface VocalRange {
  ok: true
  /** Rounded to the nearest semitone. */
  lowMidi: number
  highMidi: number
  voicedFrameCount: number
}

export interface SustainedNoteStats {
  ok: true
  /** Standard deviation of the pitch after the trim, in cents. */
  stdCents: number
  /** Mean (pitch - reference) after the trim, in cents; positive = sharp. */
  meanOffsetCents: number
  /** Voiced frames / all frames after the trim, 0..1. */
  voicedRatio: number
  isStable: boolean
}

/** Positions inside the usable range where the 3 sustained-note references sit (SPEC-02 §3). */
export const REFERENCE_POSITIONS = [0.25, 0.5, 0.75] as const

/**
 * Reference notes for the sustained-note segment: the semitones at 1/4, 1/2 and 3/4 of the
 * usable range (rounded to the nearest semitone), low to high.
 */
export function referenceNotesMidi(range: { lowMidi: number; highMidi: number }): number[] {
  const spanMidi = range.highMidi - range.lowMidi
  return REFERENCE_POSITIONS.map((position) => Math.round(range.lowMidi + spanMidi * position))
}

/**
 * Typical time between frames: median of the positive gaps between consecutive frames.
 * 0 when there are fewer than two frames.
 */
export function frameIntervalMs(frames: readonly VoiceFrame[]): number {
  const gapsMs: number[] = []
  for (let i = 1; i < frames.length; i++) {
    const gapMs = frames[i].tMs - frames[i - 1].tMs
    if (gapMs > 0) gapsMs.push(gapMs)
  }
  return percentile(gapsMs, 0.5) ?? 0
}

/** Approximate amount of voiced sound: voiced frame count x typical frame interval. */
export function voicedDurationMs(frames: readonly VoiceFrame[]): number {
  return frames.filter(isVoicedFrame).length * frameIntervalMs(frames)
}

export interface PitchOptions {
  /** Median filter width; 1 disables filtering. */
  medianWindow?: number
}

/**
 * Pitches (MIDI) of the voiced frames, in time order, median-filtered.
 * The filter runs over the voiced sequence itself (unvoiced gaps are skipped), so an isolated
 * spurious frame between silences is still smoothed by its voiced neighbours.
 */
export function voicedPitchesMidi(frames: readonly VoiceFrame[], options: PitchOptions = {}): number[] {
  const rawMidi = frames.filter(isVoicedFrame).map((frame) => hzToMidi(frame.freqHz))
  return medianFilter(rawMidi, options.medianWindow ?? MEDIAN_WINDOW_FRAMES)
}

/** Usable range from the glide segments' frames (pass low and high glide frames together). */
export function computeVocalRange(frames: readonly VoiceFrame[]): VocalRange | InsufficientData {
  if (voicedDurationMs(frames) < MIN_VOICED_MS) return INSUFFICIENT
  const pitchesMidi = voicedPitchesMidi(frames)
  const lowMidi = percentile(pitchesMidi, RANGE_LOW_Q)
  const highMidi = percentile(pitchesMidi, RANGE_HIGH_Q)
  if (lowMidi === null || highMidi === null) return INSUFFICIENT
  return {
    ok: true,
    lowMidi: Math.round(lowMidi),
    highMidi: Math.round(highMidi),
    voicedFrameCount: pitchesMidi.length,
  }
}

/**
 * Stability of one sustained note sung against `referenceMidi`.
 * The first SUSTAIN_TRIM_MS (measured from the first frame) are dropped.
 */
export function analyzeSustainedNote(
  frames: readonly VoiceFrame[],
  referenceMidi: number,
): SustainedNoteStats | InsufficientData {
  if (frames.length === 0) return INSUFFICIENT
  const startMs = frames[0].tMs
  const kept = frames.filter((frame) => frame.tMs - startMs >= SUSTAIN_TRIM_MS)
  if (voicedDurationMs(kept) < MIN_VOICED_MS) return INSUFFICIENT
  const pitchesMidi = voicedPitchesMidi(kept)

  const stdMidi = standardDeviation(pitchesMidi)
  const meanMidi = mean(pitchesMidi)
  if (stdMidi === null || meanMidi === null) return INSUFFICIENT

  const stdCents = stdMidi * 100
  const voicedRatio = kept.filter(isVoicedFrame).length / kept.length
  return {
    ok: true,
    stdCents,
    meanOffsetCents: (meanMidi - referenceMidi) * 100,
    voicedRatio,
    isStable:
      stdCents < STABLE_STD_MAX_CENTS &&
      voicedRatio >= STABLE_VOICED_RATIO_MIN &&
      Math.abs((meanMidi - referenceMidi) * 100) <= STABLE_OFFSET_MAX_CENTS,
  }
}

export interface SustainedNoteResult {
  referenceMidi: number
  stats: SustainedNoteStats | InsufficientData
}

export interface ComfortZone {
  lowMidi: number
  highMidi: number
  /** 'sustain' = from stable sustained notes; 'range-fallback' = middle half of the usable range. */
  source: 'sustain' | 'range-fallback'
}

/**
 * Comfort zone: the span of the stable notes' reference notes (GU chose option C: reference, not the
 * sung pitch), widened by COMFORT_MARGIN_SEMITONES each side and clamped to the usable range.
 * Without any stable note: the middle half of the usable range by position (option B), rounded.
 *
 * Stable notes locate the zone but never make it narrower than the fallback: with fewer stable
 * notes we know less, so the zone must not shrink below the "no information" estimate
 * (GU, 2026-12-17: one stable note gave 4 semitones vs ~16 for the fallback). A too-narrow zone
 * is widened evenly around its centre, shifted back inside the usable range when it hits an edge.
 */
export function comfortZone(
  range: { lowMidi: number; highMidi: number },
  notes: readonly SustainedNoteResult[],
): ComfortZone {
  const stableRefsMidi = notes.filter((n) => n.stats.ok && n.stats.isStable).map((n) => n.referenceMidi)
  const spanMidi = range.highMidi - range.lowMidi
  const [lowPosition, highPosition] = COMFORT_FALLBACK_POSITIONS
  const fallbackLowMidi = Math.round(range.lowMidi + spanMidi * lowPosition)
  const fallbackHighMidi = Math.round(range.lowMidi + spanMidi * highPosition)
  if (stableRefsMidi.length === 0) {
    return { lowMidi: fallbackLowMidi, highMidi: fallbackHighMidi, source: 'range-fallback' }
  }

  let lowMidi = Math.max(range.lowMidi, Math.min(...stableRefsMidi) - COMFORT_MARGIN_SEMITONES)
  let highMidi = Math.min(range.highMidi, Math.max(...stableRefsMidi) + COMFORT_MARGIN_SEMITONES)
  const missingSemitones = fallbackHighMidi - fallbackLowMidi - (highMidi - lowMidi)
  if (missingSemitones > 0) {
    const addLow = Math.floor(missingSemitones / 2)
    lowMidi -= addLow
    highMidi += missingSemitones - addLow
    if (lowMidi < range.lowMidi) {
      highMidi += range.lowMidi - lowMidi
      lowMidi = range.lowMidi
    }
    if (highMidi > range.highMidi) {
      lowMidi = Math.max(range.lowMidi, lowMidi - (highMidi - range.highMidi))
      highMidi = range.highMidi
    }
  }
  return { lowMidi, highMidi, source: 'sustain' }
}

export interface VoiceTestInput {
  /** Frames of both glide segments (low and high), in any order of segments. */
  glideFrames: readonly VoiceFrame[]
  /** One frame list per sustained note in reference order, or null when the segment was skipped. */
  sustainTakes: readonly (readonly VoiceFrame[])[] | null
}

/** Everything the result page shows. Plain JSON so it can be stored as is. */
export interface VoiceTestResult {
  range: VocalRange | InsufficientData
  notes: SustainedNoteResult[]
  comfort: ComfortZone | null
  sustainSkipped: boolean
}

/**
 * Full voice test analysis. Reference notes are re-derived from the glides with referenceNotesMidi,
 * the same way the test page chose the tones it played.
 */
export function analyzeVoiceTest({ glideFrames, sustainTakes }: VoiceTestInput): VoiceTestResult {
  const range = computeVocalRange(glideFrames)
  const sustainSkipped = sustainTakes === null
  if (!range.ok) return { range, notes: [], comfort: null, sustainSkipped }

  const referencesMidi = referenceNotesMidi(range)
  const notes: SustainedNoteResult[] = (sustainTakes ?? []).map((frames, i) => ({
    referenceMidi: referencesMidi[i],
    stats: analyzeSustainedNote(frames, referencesMidi[i]),
  }))
  return { range, notes, comfort: comfortZone(range, notes), sustainSkipped }
}
