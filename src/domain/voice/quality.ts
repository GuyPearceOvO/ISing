// Recording quality hints (SPEC-02 P1): too noisy, too quiet, too little usable sound.
// Hints only: the user may still continue (GU, 2026-12-17).
import { CLARITY_MIN, FREQ_MAX_HZ, FREQ_MIN_HZ, VOLUME_MIN_DB, isVoicedFrame, type FrameReading } from '../music/frame'

/**
 * Noisy: more than this share of the silent countdown frames had a usable pitch.
 * 【不确定】GU's starting value; tune on real devices.
 */
export const NOISY_VOICED_RATIO_MAX = 0.3

/**
 * Too quiet: more than this share of the singing frames had a clear pitch but were below
 * VOLUME_MIN_DB, so they were thrown away. 【不确定】GU's starting value; tune on real devices.
 */
export const QUIET_RATIO_MAX = 0.3

/** Too little sound: less than this share of the singing frames were usable (SPEC-02: < 30%). */
export const SPARSE_VOICED_RATIO_MIN = 0.3

export type QualityIssue = 'noisy' | 'quiet' | 'sparse'

/** A frame with a clear, plausible pitch that is only rejected because it is too soft. */
export function isTooQuietFrame({ freqHz, clarity, volumeDb }: FrameReading): boolean {
  return (
    clarity >= CLARITY_MIN &&
    volumeDb < VOLUME_MIN_DB &&
    Number.isFinite(freqHz) &&
    freqHz >= FREQ_MIN_HZ &&
    freqHz <= FREQ_MAX_HZ
  )
}

function ratio(frames: readonly FrameReading[], predicate: (frame: FrameReading) => boolean): number {
  return frames.length === 0 ? 0 : frames.filter(predicate).length / frames.length
}

export interface QualityInput {
  /** Frames recorded while singing (all takes of the segment). */
  singFrames: readonly FrameReading[]
  /** Frames from the countdown, when the user was asked to stay silent. Empty = not measured. */
  silentFrames: readonly FrameReading[]
}

/**
 * Issues for one segment, most actionable first. "sparse" is left out when "quiet" explains it.
 */
export function assessQuality({ singFrames, silentFrames }: QualityInput): QualityIssue[] {
  const issues: QualityIssue[] = []
  if (silentFrames.length > 0 && ratio(silentFrames, isVoicedFrame) > NOISY_VOICED_RATIO_MAX) issues.push('noisy')
  const quiet = ratio(singFrames, isTooQuietFrame) > QUIET_RATIO_MAX
  if (quiet) issues.push('quiet')
  if (!quiet && ratio(singFrames, isVoicedFrame) < SPARSE_VOICED_RATIO_MIN) issues.push('sparse')
  return issues
}
