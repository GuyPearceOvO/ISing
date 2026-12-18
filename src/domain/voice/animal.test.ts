import { describe, expect, it } from 'vitest'
import { animalForCenterMidi, comfortCenterMidi, voiceAnimal } from './animal'

describe('animalForCenterMidi', () => {
  it('picks the typical animal for each band', () => {
    expect(animalForCenterMidi(45)).toBe('bear')
    expect(animalForCenterMidi(52)).toBe('lion')
    expect(animalForCenterMidi(57)).toBe('dog')
    expect(animalForCenterMidi(62)).toBe('cat')
    expect(animalForCenterMidi(67)).toBe('rabbit')
    expect(animalForCenterMidi(75)).toBe('bird')
  })

  it('puts each boundary in the higher band', () => {
    expect([49, 50].map(animalForCenterMidi)).toEqual(['bear', 'lion'])
    expect([54, 55].map(animalForCenterMidi)).toEqual(['lion', 'dog'])
    expect([59, 60].map(animalForCenterMidi)).toEqual(['dog', 'cat'])
    expect([64, 65].map(animalForCenterMidi)).toEqual(['cat', 'rabbit'])
    expect([69, 70].map(animalForCenterMidi)).toEqual(['rabbit', 'bird'])
  })
})

describe('comfortCenterMidi', () => {
  it('rounds a half-semitone centre down', () => {
    expect(comfortCenterMidi({ lowMidi: 51, highMidi: 68 })).toBe(59) // 59.5
    expect(comfortCenterMidi({ lowMidi: 52, highMidi: 68 })).toBe(60)
  })
})

describe('voiceAnimal', () => {
  it('uses the comfort zone centre (GU: D#3..G#4 -> 59.5 -> dog)', () => {
    expect(voiceAnimal({ lowMidi: 51, highMidi: 68 })).toBe('dog')
    expect(voiceAnimal({ lowMidi: 59, highMidi: 61 })).toBe('cat')
  })

  it('returns null without a comfort zone', () => {
    expect(voiceAnimal(null)).toBeNull()
  })
})
