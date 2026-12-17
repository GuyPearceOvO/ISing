// Live pitch probe: mic -> pitchy -> display state, history for the graph, range stats.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPitchDetector } from '../../audio/pitch-detector'
import { FRAME_LENGTH, MicError, startMic, type MicErrorKind, type MicSession } from '../../audio/mic'
import { isVoicedFrame, stickyNoteMidi } from '../../domain/music/frame'
import { centsBetween, hzToMidi } from '../../domain/music/pitch'
import { PitchHistogram } from '../../domain/music/stats'

/** How long the graph looks back. */
export const HISTORY_WINDOW_MS = 8000
/** Unvoiced gap after which the sticky note is forgotten. */
const NOTE_MEMORY_MS = 200
/** How often range percentiles are recomputed. */
const RANGE_UPDATE_MS = 250
const RANGE_LOW_Q = 0.05
const RANGE_HIGH_Q = 0.95

export type ProbeStatus = 'idle' | 'starting' | 'running'

export interface LiveReading {
  freqHz: number
  pitchMidi: number
  /** Semitone shown to the user (with hysteresis). */
  noteMidi: number
  /** Deviation of pitchMidi from noteMidi. */
  offCents: number
}

export interface PitchRange {
  lowMidi: number
  highMidi: number
}

export interface DebugInfo {
  sampleRateHz: number
  frameLength: number
  framesPerSecond: number
}

/** One graph sample; pitchMidi null = unvoiced (gap in the line). */
export interface HistoryPoint {
  tMs: number
  pitchMidi: number | null
}

export function usePitchProbe() {
  const [status, setStatus] = useState<ProbeStatus>('idle')
  const [errorKind, setErrorKind] = useState<MicErrorKind | null>(null)
  const [live, setLive] = useState<LiveReading | null>(null)
  const [range, setRange] = useState<PitchRange | null>(null)
  const [debug, setDebug] = useState<DebugInfo | null>(null)

  const sessionRef = useRef<MicSession | null>(null)
  const rafRef = useRef<number | null>(null)
  const historyRef = useRef<HistoryPoint[]>([])
  const voicedHistogramRef = useRef(new PitchHistogram())
  // Bumped on every stop so a start() still awaiting permission can tell it was cancelled.
  const generationRef = useRef(0)

  const teardown = useCallback(async () => {
    generationRef.current++
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    const session = sessionRef.current
    sessionRef.current = null
    if (session) await session.stop()
  }, [])

  const stop = useCallback(async () => {
    await teardown()
    setStatus('idle')
    setLive(null)
  }, [teardown])

  const start = useCallback(async () => {
    if (sessionRef.current) return
    const generation = generationRef.current
    setErrorKind(null)
    setStatus('starting')

    let session: MicSession
    try {
      session = await startMic()
    } catch (err) {
      if (generation !== generationRef.current) return
      setErrorKind(err instanceof MicError ? err.kind : 'unknown')
      setStatus('idle')
      return
    }
    if (generation !== generationRef.current) {
      // Stopped (or unmounted) while waiting for permission.
      await session.stop()
      return
    }
    sessionRef.current = session

    for (const track of session.stream.getAudioTracks()) {
      track.addEventListener('ended', () => {
        if (sessionRef.current !== session) return
        setErrorKind('ended')
        void stop()
      })
    }

    // iOS suspends/interrupts the context on calls, screen lock or app switch: tell the user.
    session.audioContext.addEventListener('statechange', () => {
      if (sessionRef.current !== session) return
      if (session.audioContext.state !== 'running') {
        setErrorKind('ended')
        void stop()
      }
    })

    const { analyser, audioContext } = session
    const samples = new Float32Array(analyser.fftSize)
    const detector = createPitchDetector(analyser.fftSize)
    const sampleRateHz = audioContext.sampleRate

    let prevNoteMidi: number | null = null
    let lastVoicedMs = Number.NEGATIVE_INFINITY
    let lastRangeUpdateMs = 0
    let fpsWindowStartMs = performance.now()
    let fpsFrameCount = 0

    setDebug({ sampleRateHz, frameLength: FRAME_LENGTH, framesPerSecond: 0 })
    setStatus('running')

    const tick = (nowMs: number) => {
      if (sessionRef.current !== session) return
      analyser.getFloatTimeDomainData(samples)
      const reading = detector.detect(samples, sampleRateHz)
      const history = historyRef.current

      if (isVoicedFrame(reading)) {
        const pitchMidi = hzToMidi(reading.freqHz)
        if (nowMs - lastVoicedMs > NOTE_MEMORY_MS) prevNoteMidi = null
        const noteMidi = stickyNoteMidi(prevNoteMidi, pitchMidi)
        prevNoteMidi = noteMidi
        lastVoicedMs = nowMs
        history.push({ tMs: nowMs, pitchMidi })
        voicedHistogramRef.current.add(pitchMidi)
        const next = { freqHz: reading.freqHz, pitchMidi, noteMidi, offCents: centsBetween(noteMidi, pitchMidi) }
        // Only re-render when something visible changes (0.1 Hz / note / 1 cent).
        setLive((prev) =>
          prev &&
          prev.noteMidi === next.noteMidi &&
          Math.round(prev.offCents) === Math.round(next.offCents) &&
          prev.freqHz.toFixed(1) === next.freqHz.toFixed(1)
            ? prev
            : next,
        )
      } else {
        history.push({ tMs: nowMs, pitchMidi: null })
        setLive(null)
      }

      // Drop graph points that scrolled out of view (keep one extra second as margin).
      const cutoffMs = nowMs - HISTORY_WINDOW_MS - 1000
      let dropCount = 0
      while (dropCount < history.length && history[dropCount].tMs < cutoffMs) dropCount++
      if (dropCount > 0) history.splice(0, dropCount)

      if (nowMs - lastRangeUpdateMs >= RANGE_UPDATE_MS) {
        lastRangeUpdateMs = nowMs
        const histogram = voicedHistogramRef.current
        const lowMidi = histogram.percentile(RANGE_LOW_Q)
        const highMidi = histogram.percentile(RANGE_HIGH_Q)
        setRange((prev) =>
          lowMidi === null || highMidi === null
            ? null
            : prev && prev.lowMidi === lowMidi && prev.highMidi === highMidi
              ? prev
              : { lowMidi, highMidi },
        )
      }

      fpsFrameCount++
      if (nowMs - fpsWindowStartMs >= 1000) {
        const framesPerSecond = (fpsFrameCount * 1000) / (nowMs - fpsWindowStartMs)
        setDebug({ sampleRateHz, frameLength: FRAME_LENGTH, framesPerSecond })
        fpsWindowStartMs = nowMs
        fpsFrameCount = 0
      }

      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [stop])

  const resetRange = useCallback(() => {
    voicedHistogramRef.current.clear()
    setRange(null)
  }, [])

  // Release the mic if the component unmounts while running.
  useEffect(() => () => void teardown(), [teardown])

  return { status, errorKind, live, range, debug, historyRef, start, stop, resetRange }
}
