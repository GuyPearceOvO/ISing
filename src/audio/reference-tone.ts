// Reference tone played through the speakers before each sustained note (SPEC-02 step 4).
//
// History (decided by GU, 2026-12-17):
// 1. Pure sine -> inaudible on phone speakers for low notes (they barely reproduce < ~300 Hz).
// 2. Now a synthetic sung vowel "ah": a harmonic-rich source shaped by /a/ formant filters.
//    It sounds like a slightly robotic voice singing "啊——", works at any pitch, needs no recording
//    and has no copyright issue. Its energy sits around 0.7-3 kHz, which phone speakers do play, and
//    listeners hear the fundamental's pitch from the harmonics ("missing fundamental" / residue
//    pitch; Schouten 1940; Plack et al., "Pitch: Neural Coding and Perception", 2005).

/** Short fade in/out so the tone starts and ends without a click. */
const FADE_S = 0.03

/**
 * Formants of the vowel /a/ (as in "啊"): centre frequency and bandwidth in Hz, relative level.
 * Centre frequencies roughly between Peterson & Barney (1952) adult male and female /ɑ/
 * (male F1 730 / F2 1090 / F3 2440, female F1 850 / F2 1220 / F3 2810); bandwidths are typical
 * values for sung vowels. 【不确定】Tuned by ear; adjust if it does not sound like "啊".
 */
export const AH_FORMANTS = [
  { freqHz: 800, bandwidthHz: 90, level: 1 },
  { freqHz: 1150, bandwidthHz: 110, level: 0.6 },
  { freqHz: 2600, bandwidthHz: 160, level: 0.25 },
] as const

/** Level of the unfiltered source mixed in, so the low harmonics (and fundamental) stay present. */
const SOURCE_LEVEL = 0.12

/**
 * Gain after the formant filters, before the limiter. 【不确定】Tune for loudness on real phones.
 * The limiter keeps the output peak at about LIMIT_DB whatever the pitch.
 */
export const REFERENCE_TONE_GAIN = 4
const LIMIT_DB = -4

export interface PlayingTone {
  /** Stop early (e.g. when the user presses 重来). Safe to call more than once. */
  stop(): void
}

/** Play a synthetic "ah" at `freqHz` for `durationMs` on the context's speakers. */
export function playReferenceTone(audioContext: BaseAudioContext, freqHz: number, durationMs: number): PlayingTone {
  const startS = audioContext.currentTime
  const endS = startS + durationMs / 1000

  // Source: band-limited sawtooth = all harmonics at 1/n, like a (very plain) glottal source.
  const source = audioContext.createOscillator()
  source.type = 'sawtooth'
  source.frequency.value = freqHz

  const mix = audioContext.createGain()
  mix.gain.value = REFERENCE_TONE_GAIN

  const direct = audioContext.createGain()
  direct.gain.value = SOURCE_LEVEL
  source.connect(direct)
  direct.connect(mix)

  const filters = AH_FORMANTS.map(({ freqHz: formantHz, bandwidthHz, level }) => {
    const filter = audioContext.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = formantHz
    filter.Q.value = formantHz / bandwidthHz
    const gain = audioContext.createGain()
    gain.gain.value = level
    source.connect(filter)
    filter.connect(gain)
    gain.connect(mix)
    return [filter, gain] as const
  })

  // Brick-wall-ish limiter so no pitch clips, then the fade envelope.
  const limiter = audioContext.createDynamicsCompressor()
  limiter.threshold.value = LIMIT_DB
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.release.value = 0.1

  const envelope = audioContext.createGain()
  envelope.gain.setValueAtTime(0, startS)
  envelope.gain.linearRampToValueAtTime(1, startS + FADE_S)
  envelope.gain.setValueAtTime(1, Math.max(startS + FADE_S, endS - FADE_S))
  envelope.gain.linearRampToValueAtTime(0, endS)

  mix.connect(limiter)
  limiter.connect(envelope)
  envelope.connect(audioContext.destination)
  source.start(startS)
  source.stop(endS + 0.01)

  let stopped = false
  const nodes: AudioNode[] = [source, direct, mix, limiter, envelope, ...filters.flat()]
  const cleanup = () => {
    for (const node of nodes) node.disconnect()
  }
  source.addEventListener('ended', cleanup)
  return {
    stop() {
      if (stopped) return
      stopped = true
      try {
        source.stop()
      } catch {
        // already stopped
      }
      cleanup()
    },
  }
}
