// Mic -> pitchy frame stream for the voice test. Reuses startMic / createPitchDetector from SPEC-01.
// Frames go to an optional sink (the take being recorded) and to the graph history.
import { useCallback, useEffect, useRef, useState } from 'react'
import { MicError, startMic, type MicErrorKind, type MicSession } from '../../audio/mic'
import { createPitchDetector } from '../../audio/pitch-detector'
import { playReferenceTone } from '../../audio/reference-tone'
import { isVoicedFrame } from '../../domain/music/frame'
import { hzToMidi } from '../../domain/music/pitch'
import type { VoiceFrame } from '../../domain/voice/analyze'
import { HISTORY_WINDOW_MS, type HistoryPoint } from '../pitch-probe/use-pitch-probe'

export type FrameSink = (frame: VoiceFrame) => void

/**
 * Detection stays paused this long after a reference tone ends, so the tone's tail and room echo
 * are not taken for the user's voice.
 */
const TONE_TAIL_MS = 150

export function useVoiceCapture() {
  const [micOn, setMicOn] = useState(false)
  const [errorKind, setErrorKind] = useState<MicErrorKind | null>(null)
  const sessionRef = useRef<MicSession | null>(null)
  const rafRef = useRef<number | null>(null)
  const sinkRef = useRef<FrameSink | null>(null)
  const historyRef = useRef<HistoryPoint[]>([])
  const generationRef = useRef(0)
  /** Detection is paused until this time (performance.now clock) while a reference tone plays. */
  const pausedUntilMsRef = useRef(0)

  const stop = useCallback(async () => {
    generationRef.current++
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    sinkRef.current = null
    const session = sessionRef.current
    sessionRef.current = null
    setMicOn(false)
    if (session) await session.stop()
  }, [])

  /** Open the mic if needed. Call from a click handler. Returns false if the mic is unavailable. */
  const ensureStarted = useCallback(async (): Promise<boolean> => {
    if (sessionRef.current) return true
    const generation = generationRef.current
    setErrorKind(null)
    let session: MicSession
    try {
      session = await startMic()
    } catch (err) {
      if (generation === generationRef.current) setErrorKind(err instanceof MicError ? err.kind : 'unknown')
      return false
    }
    if (generation !== generationRef.current) {
      await session.stop()
      return false
    }
    sessionRef.current = session

    const interrupt = () => {
      if (sessionRef.current !== session) return
      setErrorKind('ended')
      void stop()
    }
    for (const track of session.stream.getAudioTracks()) track.addEventListener('ended', interrupt)
    session.audioContext.addEventListener('statechange', () => {
      if (session.audioContext.state !== 'running') interrupt()
    })

    const { analyser, audioContext } = session
    const samples = new Float32Array(analyser.fftSize)
    const detector = createPitchDetector(analyser.fftSize)
    const sampleRateHz = audioContext.sampleRate

    const tick = (nowMs: number) => {
      if (sessionRef.current !== session) return
      const history = historyRef.current
      if (performance.now() < pausedUntilMsRef.current) {
        // Reference tone playing: no detection, no frames, a gap in the curve.
        history.push({ tMs: nowMs, pitchMidi: null })
      } else {
        analyser.getFloatTimeDomainData(samples)
        const frame: VoiceFrame = { tMs: nowMs, ...detector.detect(samples, sampleRateHz) }
        sinkRef.current?.(frame)
        history.push({ tMs: nowMs, pitchMidi: isVoicedFrame(frame) ? hzToMidi(frame.freqHz) : null })
      }
      const cutoffMs = nowMs - HISTORY_WINDOW_MS - 1000
      let dropCount = 0
      while (dropCount < history.length && history[dropCount].tMs < cutoffMs) dropCount++
      if (dropCount > 0) history.splice(0, dropCount)

      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    setMicOn(true)
    return true
  }, [stop])

  /**
   * Play a reference tone through the mic session's AudioContext and pause detection meanwhile.
   * Returns a function that stops the tone early (and resumes detection).
   */
  const playTone = useCallback((freqHz: number, durationMs: number): (() => void) => {
    const session = sessionRef.current
    if (!session) return () => {}
    pausedUntilMsRef.current = performance.now() + durationMs + TONE_TAIL_MS
    const tone = playReferenceTone(session.audioContext, freqHz, durationMs)
    return () => {
      tone.stop()
      pausedUntilMsRef.current = 0
    }
  }, [])

  /** Route frames to `sink` (or stop routing with null). */
  const setSink = useCallback((sink: FrameSink | null) => {
    sinkRef.current = sink
  }, [])

  const clearHistory = useCallback(() => {
    historyRef.current = []
  }, [])

  useEffect(() => () => void stop(), [stop])

  return { micOn, errorKind, historyRef, ensureStarted, stop, setSink, clearHistory, playTone }
}
