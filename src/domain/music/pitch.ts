// Pure pitch conversions. Internal pitch unit is MIDI (float); Hz only at the audio boundary.
// Reference: 12-TET with A4 = 440 Hz = MIDI 69.

export const A4_MIDI = 69
export const A4_HZ = 440

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

/** Convert a frequency in Hz to a (fractional) MIDI note number. */
export function hzToMidi(freqHz: number): number {
  if (!Number.isFinite(freqHz) || freqHz <= 0) {
    throw new RangeError(`freqHz must be a positive finite number, got ${freqHz}`)
  }
  return A4_MIDI + 12 * Math.log2(freqHz / A4_HZ)
}

/** Convert a (fractional) MIDI note number to a frequency in Hz. */
export function midiToHz(pitchMidi: number): number {
  return A4_HZ * 2 ** ((pitchMidi - A4_MIDI) / 12)
}

/** Name of the nearest semitone in scientific pitch notation, e.g. 69 -> "A4", 61 -> "C#4". */
export function midiToNoteName(pitchMidi: number): string {
  if (!Number.isFinite(pitchMidi)) {
    throw new RangeError(`pitchMidi must be finite, got ${pitchMidi}`)
  }
  const nearestMidi = Math.round(pitchMidi)
  const pitchClass = ((nearestMidi % 12) + 12) % 12
  const octave = Math.floor(nearestMidi / 12) - 1
  return `${NOTE_NAMES[pitchClass]}${octave}`
}

/** Interval from one pitch to another in cents (100 cents = 1 semitone). */
export function centsBetween(fromMidi: number, toMidi: number): number {
  return (toMidi - fromMidi) * 100
}

/** Deviation from the nearest semitone in cents, in [-50, 50]; positive = sharp. */
export function centsFromNearestSemitone(pitchMidi: number): number {
  return centsBetween(Math.round(pitchMidi), pitchMidi)
}
