// Reference tone played through the speakers before each sustained note (SPEC-02 step 4).
//
// Changed by GU on 2026-12-17 from a pure sine (inaudible on phone speakers for low notes) to a
// soft harmonic tone: phone speakers barely reproduce < ~300 Hz, but they do play the 2nd-5th
// harmonics, and listeners still hear the pitch of the fundamental from them
// (the "missing fundamental" / residue pitch effect; e.g. Schouten 1940, Plack et al. "Pitch", 2005).

/** Short fade in/out so the tone starts and ends without a click. */
const FADE_S = 0.02

/**
 * Peak gain (0..1). The periodic wave is normalized to a peak of 1, so this stays below clipping.
 * 【不确定】Tune for loudness on real phone speakers.
 */
export const REFERENCE_TONE_GAIN = 0.85

/**
 * Relative amplitudes of harmonics 1..5 (index 0 = fundamental). Falling like a soft electric piano.
 * 【不确定】Timbre chosen by ear; adjust if it sounds harsh.
 */
export const REFERENCE_HARMONICS = [1, 0.7, 0.45, 0.3, 0.15] as const

const waveCache = new WeakMap<BaseAudioContext, PeriodicWave>()

function harmonicWave(audioContext: BaseAudioContext): PeriodicWave {
  let wave = waveCache.get(audioContext)
  if (!wave) {
    // Index 0 is the DC term; index n is the n-th harmonic. Sine terms go in `imag`.
    const real = new Float32Array(REFERENCE_HARMONICS.length + 1)
    const imag = new Float32Array(REFERENCE_HARMONICS.length + 1)
    REFERENCE_HARMONICS.forEach((amplitude, i) => (imag[i + 1] = amplitude))
    wave = audioContext.createPeriodicWave(real, imag)
    waveCache.set(audioContext, wave)
  }
  return wave
}

export interface PlayingTone {
  /** Stop early (e.g. when the user presses 重来). Safe to call more than once. */
  stop(): void
}

export function playReferenceTone(audioContext: AudioContext, freqHz: number, durationMs: number): PlayingTone {
  const startS = audioContext.currentTime
  const endS = startS + durationMs / 1000
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.setPeriodicWave(harmonicWave(audioContext))
  oscillator.frequency.value = freqHz
  gain.gain.setValueAtTime(0, startS)
  gain.gain.linearRampToValueAtTime(REFERENCE_TONE_GAIN, startS + FADE_S)
  gain.gain.setValueAtTime(REFERENCE_TONE_GAIN, Math.max(startS + FADE_S, endS - FADE_S))
  gain.gain.linearRampToValueAtTime(0, endS)
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  oscillator.start(startS)
  oscillator.stop(endS + 0.01)

  let stopped = false
  const cleanup = () => {
    oscillator.disconnect()
    gain.disconnect()
  }
  oscillator.addEventListener('ended', cleanup)
  return {
    stop() {
      if (stopped) return
      stopped = true
      try {
        oscillator.stop()
      } catch {
        // already stopped
      }
      cleanup()
    },
  }
}
