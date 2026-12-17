// /test: guided 3-segment voice test. Step 3 only collects frames per segment (no analysis yet).
import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router'
import { PitchGraph } from '../../components/PitchGraph'
import { isVoicedFrame } from '../../domain/music/frame'
import type { VoiceFrame } from '../../domain/voice/analyze'
import { zhCN } from '../../lib/i18n/zh-CN'
import { INITIAL_TEST_STATE, SEGMENTS, testReducer, type SegmentId } from './test-machine'
import { useVoiceCapture } from './use-voice-capture'

const t = zhCN.voiceTest

const primaryButton =
  'flex min-h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95 disabled:opacity-60'
const secondaryButton =
  'flex min-h-12 w-full items-center justify-center rounded-full border-2 border-primary font-semibold text-primary-text active:bg-primary/10'
const textButton = 'flex min-h-11 w-full items-center justify-center text-muted'

export function VoiceTestPage() {
  const [state, dispatch] = useReducer(testReducer, INITIAL_TEST_STATE)
  const capture = useVoiceCapture()
  const { setSink, clearHistory, stop } = capture
  const [starting, setStarting] = useState(false)
  const [remainingMs, setRemainingMs] = useState(0)
  // Bumped on every "start" so a retried segment gets fresh take keys.
  const [runId, setRunId] = useState(0)
  // Key of the take whose capture has begun; until then the take is in its prepare pause.
  const [capturingKey, setCapturingKey] = useState<string | null>(null)

  const segment = SEGMENTS[Math.min(state.segmentIndex, SEGMENTS.length - 1)]
  const recording = state.phase === 'recording'
  const takeKey = `${runId}:${state.segmentIndex}:${state.takeIndex}`
  const preparing = recording && capturingKey !== takeKey

  // Run one take: optional prepare pause, then capture frames for takeDurationMs.
  useEffect(() => {
    if (state.phase !== 'recording') return
    const spec = SEGMENTS[state.segmentIndex]
    const takeNumber = state.takeIndex + 1
    const key = `${runId}:${state.segmentIndex}:${state.takeIndex}`
    let cancelled = false
    const timeouts: number[] = []
    let intervalId = 0
    const buffer: VoiceFrame[] = []

    const beginCapture = () => {
      if (cancelled) return
      setCapturingKey(key)
      clearHistory()
      setSink((frame) => buffer.push(frame))
      const endAtMs = performance.now() + spec.takeDurationMs
      setRemainingMs(spec.takeDurationMs)
      intervalId = window.setInterval(() => setRemainingMs(Math.max(0, endAtMs - performance.now())), 100)
      timeouts.push(
        window.setTimeout(() => {
          setSink(null)
          window.clearInterval(intervalId)
          if (cancelled) return
          const voicedCount = buffer.filter(isVoicedFrame).length
          console.info(
            `[voice-test] ${spec.id} take ${takeNumber}/${spec.takeCount}: ${buffer.length} frames, ${voicedCount} voiced`,
          )
          dispatch({ type: 'take-done', frames: buffer })
        }, spec.takeDurationMs),
      )
    }

    // Always start from a timer callback (prepareMs may be 0) so the effect itself sets no state.
    timeouts.push(window.setTimeout(beginCapture, spec.prepareMs))

    return () => {
      cancelled = true
      setSink(null)
      window.clearInterval(intervalId)
      for (const id of timeouts) window.clearTimeout(id)
    }
  }, [state.phase, state.segmentIndex, state.takeIndex, runId, setSink, clearHistory])

  // Log each finished segment's total frame count (SPEC-02 step 3 verification).
  useEffect(() => {
    if (state.phase !== 'review') return
    const total = state.takes.reduce((sum, take) => sum + take.length, 0)
    console.info(`[voice-test] segment ${segment.id} done: ${state.takes.length} take(s), ${total} frames`)
  }, [state.phase, state.takes, segment.id])

  // Mic interrupted mid-take: go back to this segment's intro (the error message is shown).
  useEffect(() => {
    if (capture.errorKind && state.phase === 'recording') dispatch({ type: 'retry' })
  }, [capture.errorKind, state.phase])

  // Release the mic once the test is over.
  useEffect(() => {
    if (state.phase === 'finished') void stop()
  }, [state.phase, stop])

  const onStart = async () => {
    setStarting(true)
    const ok = await capture.ensureStarted()
    setStarting(false)
    if (!ok) return
    setRunId((id) => id + 1)
    dispatch({ type: 'start' })
  }

  if (state.phase === 'finished') {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-6 pb-8">
        <h1 className="text-2xl font-semibold">{t.finishedTitle}</h1>
        <ul className="flex flex-col gap-2 rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5">
          {SEGMENTS.map(({ id }) => (
            <li key={id} className="flex justify-between gap-4">
              <span>{t.segments[id].title}</span>
              <span className="text-muted tabular-nums">{outcomeLabel(state.outcomes[id])}</span>
            </li>
          ))}
        </ul>
        <Link to="/result" className={`${primaryButton} mt-auto`}>
          {t.viewResult}
        </Link>
      </div>
    )
  }

  const copy = t.segments[segment.id]
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-6 pb-8">
      <header>
        <p className="text-sm text-muted">{t.progress(state.segmentIndex + 1, SEGMENTS.length)}</p>
        <h1 className="text-2xl font-semibold">{copy.title}</h1>
        <p className="mt-2 leading-relaxed">{copy.instruction}</p>
      </header>

      {capture.errorKind && (
        <p role="alert" className="rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm leading-relaxed">
          {zhCN.errors[capture.errorKind]}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5" aria-live="polite">
        <div className="mb-2 flex h-7 items-baseline justify-between text-sm" data-testid="take-status">
          {recording && segment.takeCount > 1 && (
            <span>
              {preparing
                ? t.preparing(state.takeIndex + 1, segment.takeCount)
                : t.singNote(state.takeIndex + 1, segment.takeCount)}
            </span>
          )}
          {recording && segment.takeCount === 1 && <span>{t.recording}</span>}
          {recording && !preparing && (
            <span className="text-2xl font-semibold tabular-nums" data-testid="countdown">
              {t.secondsLeft(Math.ceil(remainingMs / 1000))}
            </span>
          )}
          {state.phase === 'review' && <span className="text-accent-text">✓ {t.segmentDone}</span>}
        </div>
        <PitchGraph historyRef={capture.historyRef} running={recording} />
      </section>

      <div className="mt-auto flex flex-col gap-2">
        {state.phase === 'intro' && (
          <>
            <button type="button" className={primaryButton} disabled={starting} onClick={() => void onStart()}>
              {starting ? zhCN.starting : t.startSegment}
            </button>
            <button type="button" className={textButton} onClick={() => dispatch({ type: 'skip' })}>
              {t.skip}
            </button>
          </>
        )}
        {state.phase === 'recording' && (
          <button type="button" className={secondaryButton} onClick={() => dispatch({ type: 'retry' })}>
            {t.retry}
          </button>
        )}
        {state.phase === 'review' && (
          <>
            <button type="button" className={primaryButton} onClick={() => dispatch({ type: 'next' })}>
              {state.segmentIndex + 1 < SEGMENTS.length ? t.next : t.finish}
            </button>
            <button type="button" className={secondaryButton} onClick={() => dispatch({ type: 'retry' })}>
              {t.retry}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function outcomeLabel(outcome: (typeof INITIAL_TEST_STATE.outcomes)[SegmentId]): string {
  if (!outcome || outcome.status === 'skipped') return t.finishedSkipped
  return t.finishedRecorded(outcome.takes.reduce((sum, take) => sum + take.length, 0))
}
