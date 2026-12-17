// Voice animal (SPEC-03): a playful label picked from the comfort zone's centre pitch.
// Not a voice classification (fach): that would also need timbre and register breaks.
import type { ComfortZone } from './analyze'

export const VOICE_ANIMALS = ['whale', 'bear', 'deer', 'cat', 'dolphin', 'lark'] as const
export type VoiceAnimal = (typeof VOICE_ANIMALS)[number]

/**
 * Lowest centre pitch (MIDI, inclusive) for each animal after the first, in VOICE_ANIMALS order:
 * whale < D3 (50) <= bear < G3 (55) <= deer < C4 (60) <= cat < F4 (65) <= dolphin < A#4 (70) <= lark.
 * 【不确定】GU's starting values; tune once real results come in.
 */
export const VOICE_ANIMAL_LOWER_BOUNDS_MIDI = [50, 55, 60, 65, 70] as const

/** Centre of the comfort zone, rounded down so a result on a boundary never flips between animals. */
export function comfortCenterMidi(comfort: Pick<ComfortZone, 'lowMidi' | 'highMidi'>): number {
  return Math.floor((comfort.lowMidi + comfort.highMidi) / 2)
}

/** Animal for a centre pitch (MIDI). */
export function animalForCenterMidi(centerMidi: number): VoiceAnimal {
  const index = VOICE_ANIMAL_LOWER_BOUNDS_MIDI.filter((boundMidi) => centerMidi >= boundMidi).length
  return VOICE_ANIMALS[index]
}

/** Animal for a stored result's comfort zone; null when there is no comfort zone. */
export function voiceAnimal(comfort: Pick<ComfortZone, 'lowMidi' | 'highMidi'> | null): VoiceAnimal | null {
  return comfort ? animalForCenterMidi(comfortCenterMidi(comfort)) : null
}
