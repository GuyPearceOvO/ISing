// Reference tone: a short sine wave played through the speakers (SPEC-02 step 4).

/** Short fade in/out so the tone starts and ends without a click. */
const FADE_S = 0.02
/** Peak gain of the tone (0..1). 【不确定】Tune for loudness on phone speakers. */
export const REFERENCE_TONE_GAIN = 0.3

export interface PlayingTone {
  /** Stop early (e.g. when the user presses 重来). Safe to call more than once. */
  stop(): void
}

export function playReferenceTone(audioContext: AudioContext, freqHz: number, durationMs: number): PlayingTone {
  const startS = audioContext.currentTime
  const endS = startS + durationMs / 1000
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = 'sine'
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
