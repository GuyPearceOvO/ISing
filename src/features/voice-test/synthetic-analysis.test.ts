// SPEC-02 §4 "合成音测试": synthetic sine sweeps run through the real detector (pitchy) and the full
// analysis. No microphone: audio is generated in memory, framed like AnalyserNode, then analysed.
import { describe, expect, it } from 'vitest'
import { FRAME_LENGTH } from '../../audio/mic'
import { createPitchDetector } from '../../audio/pitch-detector'
import { midiToHz, midiToNoteName } from '../../domain/music/pitch'
import { analyzeVoiceTest, referenceNotesMidi, type VoiceFrame } from '../../domain/voice/analyze'

const SAMPLE_RATE_HZ = 48_000
const FRAME_RATE_HZ = 60
const AMPLITUDE = 0.3

/** Exponential sine sweep from startHz to endHz over durationMs (continuous phase). */
function sweep(startHz: number, endHz: number, durationMs: number): Float32Array {
  const sampleCount = Math.round((SAMPLE_RATE_HZ * durationMs) / 1000)
  const durationS = durationMs / 1000
  const ratio = endHz / startHz
  const samples = new Float32Array(sampleCount)
  for (let i = 0; i < sampleCount; i++) {
    const tS = i / SAMPLE_RATE_HZ
    // phase(t) = 2π f0 T / ln(k) * (k^(t/T) - 1) for f(t) = f0 * k^(t/T)
    const phase =
      ratio === 1
        ? 2 * Math.PI * startHz * tS
        : ((2 * Math.PI * startHz * durationS) / Math.log(ratio)) * (ratio ** (tS / durationS) - 1)
    samples[i] = AMPLITUDE * Math.sin(phase)
  }
  return samples
}

/** Cut audio into frames the way the app does: one FRAME_LENGTH window per animation frame. */
function toFrames(samples: Float32Array): VoiceFrame[] {
  const detector = createPitchDetector(FRAME_LENGTH)
  const hop = SAMPLE_RATE_HZ / FRAME_RATE_HZ
  const frames: VoiceFrame[] = []
  for (let start = 0; start + FRAME_LENGTH <= samples.length; start += hop) {
    const window = samples.subarray(Math.round(start), Math.round(start) + FRAME_LENGTH)
    frames.push({ tMs: (start / SAMPLE_RATE_HZ) * 1000, ...detector.detect(window, SAMPLE_RATE_HZ) })
  }
  return frames
}

describe('synthetic sine sweeps through pitchy and the full analysis', () => {
  // Low glide: from a comfortable 220 Hz down to 110 Hz; high glide: 220 Hz up to 440 Hz.
  const glideFrames = [...toFrames(sweep(220, 110, 10_000)), ...toFrames(sweep(220, 440, 10_000))]

  it('110 Hz -> 440 Hz gives a usable range of A2-A4 within 1 semitone', () => {
    const result = analyzeVoiceTest({ glideFrames, sustainTakes: null })
    expect(result.range.ok).toBe(true)
    if (!result.range.ok) return
    // A2 = MIDI 45, A4 = MIDI 69
    expect(Math.abs(result.range.lowMidi - 45)).toBeLessThanOrEqual(1)
    expect(Math.abs(result.range.highMidi - 69)).toBeLessThanOrEqual(1)
    console.info(
      `synthetic range: ${midiToNoteName(result.range.lowMidi)}-${midiToNoteName(result.range.highMidi)}`,
    )
  })

  it('steady sines at the reference notes are stable and give a comfort zone from them', () => {
    const rangeOnly = analyzeVoiceTest({ glideFrames, sustainTakes: null })
    if (!rangeOnly.range.ok) throw new Error('range expected')
    const refs = referenceNotesMidi(rangeOnly.range)
    const sustainTakes = refs.map((refMidi) => toFrames(sweep(midiToHz(refMidi), midiToHz(refMidi), 3_000)))

    const result = analyzeVoiceTest({ glideFrames, sustainTakes })
    expect(result.notes).toHaveLength(3)
    for (const note of result.notes) {
      expect(note.stats.ok).toBe(true)
      if (!note.stats.ok) continue
      expect(note.stats.isStable).toBe(true)
      expect(note.stats.stdCents).toBeLessThan(5)
      expect(Math.abs(note.stats.meanOffsetCents)).toBeLessThan(5)
    }
    expect(result.comfort).toEqual({
      lowMidi: Math.max(rangeOnly.range.lowMidi, refs[0] - 2),
      highMidi: Math.min(rangeOnly.range.highMidi, refs[2] + 2),
      source: 'sustain',
    })
  })

  it('silence gives "insufficient data" without throwing', () => {
    const silent = toFrames(new Float32Array(SAMPLE_RATE_HZ * 10))
    expect(analyzeVoiceTest({ glideFrames: silent, sustainTakes: null }).range).toEqual({
      ok: false,
      reason: 'insufficient-data',
    })
  })
})
