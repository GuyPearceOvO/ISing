// Per-frame pitch detection with pitchy (McLeod Pitch Method).
import { PitchDetector } from 'pitchy'
import { rmsDb, type FrameReading } from '../domain/music/frame'

export interface FramePitchDetector {
  /** Analyse one frame of time-domain samples (length must equal the configured frame length). */
  detect(samples: Float32Array, sampleRate: number): FrameReading
}

export function createPitchDetector(frameLength: number): FramePitchDetector {
  const detector = PitchDetector.forFloat32Array(frameLength)
  return {
    detect(samples, sampleRate) {
      const [freqHz, clarity] = detector.findPitch(samples, sampleRate)
      return { freqHz, clarity, volumeDb: rmsDb(samples) }
    },
  }
}
