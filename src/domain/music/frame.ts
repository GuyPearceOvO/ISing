// Pure per-frame decisions for live pitch display.

/** Minimum McLeod clarity to trust a frame (SPEC-01: clarity >= 0.9). */
export const CLARITY_MIN = 0.9

/**
 * Minimum frame RMS level in dBFS to count as "singing".
 * 【不确定】Chosen empirically for phone mics with AGC off; tune on real devices
 * together with vocal-audio-expert.
 */
export const VOLUME_MIN_DB = -50

/** Plausible sung fundamental range (roughly G1..B6). Outside it we treat the frame as noise. */
export const FREQ_MIN_HZ = 50
export const FREQ_MAX_HZ = 2000

/**
 * Extra cents beyond the 50-cent semitone boundary required before the displayed note changes.
 * Keeps the note name from flickering on a sustained tone that sits near a boundary.
 */
export const NOTE_HYSTERESIS_CENTS = 15

/** RMS level of a sample frame in dBFS (full-scale = 1.0). Silence -> -Infinity. */
export function rmsDb(samples: ArrayLike<number>): number {
  if (samples.length === 0) return Number.NEGATIVE_INFINITY
  let sumSquares = 0
  for (let i = 0; i < samples.length; i++) sumSquares += samples[i] * samples[i]
  const rms = Math.sqrt(sumSquares / samples.length)
  return rms === 0 ? Number.NEGATIVE_INFINITY : 20 * Math.log10(rms)
}

export interface FrameReading {
  freqHz: number
  clarity: number
  volumeDb: number
}

/** Whether a frame's pitch estimate should be shown and recorded. */
export function isVoicedFrame({ freqHz, clarity, volumeDb }: FrameReading): boolean {
  return (
    clarity >= CLARITY_MIN &&
    volumeDb >= VOLUME_MIN_DB &&
    Number.isFinite(freqHz) &&
    freqHz >= FREQ_MIN_HZ &&
    freqHz <= FREQ_MAX_HZ
  )
}

/**
 * Semitone to display for `pitchMidi`, with hysteresis around the previous displayed note.
 * The note only changes once the pitch is more than (50 + hysteresisCents) cents away from it.
 */
export function stickyNoteMidi(
  prevNoteMidi: number | null,
  pitchMidi: number,
  hysteresisCents: number = NOTE_HYSTERESIS_CENTS,
): number {
  const nearestMidi = Math.round(pitchMidi)
  if (prevNoteMidi === null || nearestMidi === prevNoteMidi) return nearestMidi
  const distanceCents = Math.abs(pitchMidi - prevNoteMidi) * 100
  return distanceCents > 50 + hysteresisCents ? nearestMidi : prevNoteMidi
}
