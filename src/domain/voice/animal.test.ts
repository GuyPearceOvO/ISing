import { describe, expect, it } from 'vitest'
import { animalForCenterMidi, comfortCenterMidi, voiceAnimal } from './animal'

describe('animalForCenterMidi', () => {
  it('picks the typical animal for each band', () => {
    expect(animalForCenterMidi(45)).toBe('whale')
    expect(animalForCenterMidi(52)).toBe('bear')
    expect(animalForCenterMidi(57)).toBe('deer')
    expect(animalForCenterMidi(62)).toBe('cat')
    expect(animalForCenterMidi(67)).toBe('dolphin')
    expect(animalForCenterMidi(75)).toBe('lark')
  })

  it('puts each boundary in the higher band', () => {
    expect([49, 50].map(animalForCenterMidi)).toEqual(['whale', 'bear'])
    expect([54, 55].map(animalForCenterMidi)).toEqual(['bear', 'deer'])
    expect([59, 60].map(animalForCenterMidi)).toEqual(['deer', 'cat'])
    expect([64, 65].map(animalForCenterMidi)).toEqual(['cat', 'dolphin'])
    expect([69, 70].map(animalForCenterMidi)).toEqual(['dolphin', 'lark'])
  })
})

describe('comfortCenterMidi', () => {
  it('rounds a half-semitone centre down', () => {
    expect(comfortCenterMidi({ lowMidi: 51, highMidi: 68 })).toBe(59) // 59.5
    expect(comfortCenterMidi({ lowMidi: 52, highMidi: 68 })).toBe(60)
  })
})

describe('voiceAnimal', () => {
  it('uses the comfort zone centre (GU: D#3..G#4 -> 59.5 -> deer)', () => {
    expect(voiceAnimal({ lowMidi: 51, highMidi: 68 })).toBe('deer')
    expect(voiceAnimal({ lowMidi: 59, highMidi: 61 })).toBe('cat')
  })

  it('returns null without a comfort zone', () => {
    expect(voiceAnimal(null)).toBeNull()
  })
})
