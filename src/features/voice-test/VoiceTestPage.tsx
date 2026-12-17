// /test: guided 3-segment voice test. Step 3 only collects frames per segment (no analysis yet).
import { useEffect, useMemo, useReducer, useState } from 'react'
import { Link } from 'react-router'
import { PitchGraph } from '../../components/PitchGraph'
import { isVoicedFrame } from '../../domain/music/frame'
import { midiToHz } from '../../domain/music/pitch'
import {
  analyzeVoiceTest,
  computeVocalRange,
  referenceNotesMidi,
  type VoiceFrame,
  type VoiceTestResult,
} from '../../domain/voice/analyze'
import { assessQuality, type QualityIssue } from '../../domain/voice/quality'
import { zhCN } from '../../lib/i18n/zh-CN'
import type { ResultLocationState } from '../voice-result/ResultPage'
import { saveLatestResult } from '../voice-result/result-storage'
import {
  INITIAL_TEST_STATE,
  SEGMENTS,
  takeStages,
  testReducer,
  type SegmentId,
  type SegmentSpec,
  type TakeStage,
} from './test-machine'
import { useVoiceCapture } from './use-voice-capture'

const t = zhCN.voiceTest

const primaryButton =
  'flex min-h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95 disabled:bg-line disabled:text-muted disabled:shadow-none'
const secondaryButton =
  'flex min-h-12 w-full items-center justify-center rounded-full border-2 border-primary font-semibold text-primary-text active:bg-primary/10'
const textButton = 'flex min-h-11 w-full items-center justify-center text-muted'

export function VoiceTestPage() {
  const [state, dispatch] = useReducer(testReducer, INITIAL_TEST_STATE)
  const capture = useVoiceCapture()
  const { setSink, clearHistory, stop, playTone } = capture
  const [starting, setStarting] = useState(false)
  const [remainingMs, setRemainingMs] = useState(0)
  // Bumped on every "start" so a retried segment gets fresh take keys.
  const [runId, setRunId] = useState(0)
  // Stage of the take currently running, tagged with that take's key.
  const [stageInfo, setStageInfo] = useState<{ key: string; stage: TakeStage } | null>(null)

  const segment = SEGMENTS[Math.min(state.segmentIndex, SEGMENTS.length - 1)]
  const recording = state.phase === 'recording'
  const takeKey = `${runId}:${state.segmentIndex}:${state.takeIndex}`
  const stage: TakeStage | null = recording && stageInfo?.key === takeKey ? stageInfo.stage : null

  // Usable range from the two glides decides the sustained notes' reference tones.
  // No range -> the sustain segment cannot start (GU, 2026-12-17).
  const referenceNotes = useMemo(() => {
    const glideFrames = (['low-glide', 'high-glide'] as const).flatMap((id) => {
      const outcome = state.outcomes[id]
      return outcome?.status === 'recorded' ? outcome.takes.flat() : []
    })
    const range = computeVocalRange(glideFrames)
    return range.ok ? referenceNotesMidi(range) : null
  }, [state.outcomes])
  const sustainBlocked = segment.id === 'sustain' && referenceNotes === null

  // Full analysis once the test is over (SPEC-02 step 5).
  const result: VoiceTestResult | null = useMemo(() => {
    if (state.phase !== 'finished') return null
    const recordedFrames = (id: SegmentId) => {
      const outcome = state.outcomes[id]
      return outcome?.status === 'recorded' ? outcome.takes : null
    }
    return analyzeVoiceTest({
      glideFrames: [...(recordedFrames('low-glide')?.flat() ?? []), ...(recordedFrames('high-glide')?.flat() ?? [])],
      sustainTakes: recordedFrames('sustain'),
    })
  }, [state.phase, state.outcomes])

  // Persist as the latest result as soon as the test is finished (SPEC-02 step 6).
  useEffect(() => {
    if (!result) return
    console.info('[voice-test] result', result)
    if (!saveLatestResult(result)) console.warn('[voice-test] result could not be saved (storage unavailable)')
  }, [result])

  // Run one take through its timed stages (rest -> listen -> countdown -> sing); record only while singing.
  useEffect(() => {
    if (state.phase !== 'recording') return
    const spec = SEGMENTS[state.segmentIndex]
    const stages = takeStages(spec, state.takeIndex)
    const takeNumber = state.takeIndex + 1
    const key = `${runId}:${state.segmentIndex}:${state.takeIndex}`
    let cancelled = false
    let stageEndAtMs = 0
    const timeouts: number[] = []
    const intervalId = window.setInterval(() => setRemainingMs(Math.max(0, stageEndAtMs - performance.now())), 100)
    const buffer: VoiceFrame[] = []
    const silentBuffer: VoiceFrame[] = []
    let stopTone: (() => void) | null = null
    const referenceMidi = referenceNotes?.[state.takeIndex]

    const runStage = (index: number) => {
      if (cancelled) return
      const { stage: current, durationMs } = stages[index]
      stageEndAtMs = performance.now() + durationMs
      setStageInfo({ key, stage: current })
      setRemainingMs(durationMs)
      if (current === 'sing') {
        clearHistory()
        setSink((frame) => buffer.push(frame))
      } else if (current === 'countdown' && spec.silentCountdown) {
        setSink((frame) => silentBuffer.push(frame))
      } else {
        setSink(null)
      }
      if (current === 'listen' && referenceMidi !== undefined) {
        stopTone = playTone(midiToHz(referenceMidi), durationMs)
      }
      timeouts.push(
        window.setTimeout(() => {
          setSink(null)
          if (cancelled) return
          if (index + 1 < stages.length) {
            runStage(index + 1)
            return
          }
          const voicedCount = buffer.filter(isVoicedFrame).length
          const silentNote = spec.silentCountdown
            ? `; countdown ${silentBuffer.length} frames, ${silentBuffer.filter(isVoicedFrame).length} voiced`
            : ''
          console.info(
            `[voice-test] ${spec.id} take ${takeNumber}/${spec.takeCount}: ${buffer.length} frames, ${voicedCount} voiced${silentNote}`,
          )
          dispatch({ type: 'take-done', frames: buffer, silentFrames: silentBuffer })
        }, durationMs),
      )
    }

    // Start from a timer callback so the effect itself sets no state.
    timeouts.push(window.setTimeout(() => runStage(0), 0))

    return () => {
      cancelled = true
      setSink(null)
      stopTone?.()
      window.clearInterval(intervalId)
      for (const id of timeouts) window.clearTimeout(id)
    }
  }, [state.phase, state.segmentIndex, state.takeIndex, runId, referenceNotes, setSink, clearHistory, playTone])

  // Quality hints for the segment just recorded (SPEC-02 P1). Hints only; "next" stays available.
  const qualityIssues: QualityIssue[] = useMemo(
    () =>
      state.phase === 'review'
        ? assessQuality({ singFrames: state.takes.flat(), silentFrames: state.silentTakes.flat() })
        : [],
    [state.phase, state.takes, state.silentTakes],
  )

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
        <Link
          to="/result"
          state={result ? ({ result } satisfies ResultLocationState) : undefined}
          className={`${primaryButton} mt-auto`}
        >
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
        <div className="mb-2 flex min-h-9 items-center justify-between gap-2 text-sm" data-testid="take-status">
          {recording && (
            <span>
              {segment.takeCount > 1 && <span className="mr-2 font-medium">{t.noteProgress(state.takeIndex + 1, segment.takeCount)}</span>}
              {stageLabel(stage, segment)}
            </span>
          )}
          {stage === 'countdown' && (
            <span className="text-3xl font-semibold text-primary-text tabular-nums" data-testid="countdown">
              {Math.max(1, Math.ceil(remainingMs / 1000))}
            </span>
          )}
          {stage === 'sing' && (
            <span className="text-2xl font-semibold tabular-nums" data-testid="countdown">
              {t.secondsLeft(Math.ceil(remainingMs / 1000))}
            </span>
          )}
          {state.phase === 'review' && qualityIssues.length === 0 && (
            <span className="text-accent-text">✓ {t.segmentDone}</span>
          )}
        </div>
        <PitchGraph historyRef={capture.historyRef} running={recording} />
      </section>

      <div className="mt-auto flex flex-col gap-2">
        {state.phase === 'intro' && sustainBlocked && (
          <>
            <p role="status" className="rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm" data-testid="sustain-blocked">
              {t.sustainBlocked}
            </p>
            <button type="button" className={primaryButton} disabled>
              {t.startSegment}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={secondaryButton} onClick={() => dispatch({ type: 'redo', segmentIndex: 0 })}>
                {t.redoLowGlide}
              </button>
              <button type="button" className={secondaryButton} onClick={() => dispatch({ type: 'redo', segmentIndex: 1 })}>
                {t.redoHighGlide}
              </button>
            </div>
          </>
        )}
        {state.phase === 'intro' && !sustainBlocked && (
          <>
            <button type="button" className={primaryButton} disabled={starting} onClick={() => void onStart()}>
              {starting ? zhCN.starting : t.startSegment}
            </button>
            {segment.skippable && (
              <button type="button" className={textButton} onClick={() => dispatch({ type: 'skip' })}>
                {t.skip}
              </button>
            )}
          </>
        )}
        {state.phase === 'recording' && (
          <button type="button" className={secondaryButton} onClick={() => dispatch({ type: 'retry' })}>
            {t.retry}
          </button>
        )}
        {state.phase === 'review' && qualityIssues.length > 0 && (
          <div role="status" className="rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm leading-relaxed" data-testid="quality-hints">
            <ul className="flex flex-col gap-2">
              {qualityIssues.map((issue) => (
                <li key={issue} data-issue={issue}>
                  {t.quality[issue]}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted">{t.qualityCanContinue}</p>
          </div>
        )}
        {state.phase === 'review' && (
          <>
            {/* With a hint, "record again" becomes the main action; "next" is still allowed. */}
            <button
              type="button"
              className={qualityIssues.length > 0 ? secondaryButton : primaryButton}
              onClick={() => dispatch({ type: 'next' })}
            >
              {state.segmentIndex + 1 < SEGMENTS.length ? t.next : t.finish}
            </button>
            <button
              type="button"
              className={qualityIssues.length > 0 ? primaryButton : secondaryButton}
              onClick={() => dispatch({ type: 'retry' })}
            >
              {t.retry}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function stageLabel(stage: TakeStage | null, { takeCount, silentCountdown }: SegmentSpec): string {
  switch (stage) {
    case 'rest':
      return t.stageRest
    case 'listen':
      return t.stageListen
    case 'countdown':
      return silentCountdown ? t.stageCountdownSilent : t.stageCountdown
    case 'sing':
      return takeCount > 1 ? t.stageSing : t.recording
    default:
      return ''
  }
}

function outcomeLabel(outcome: (typeof INITIAL_TEST_STATE.outcomes)[SegmentId]): string {
  if (!outcome || outcome.status === 'skipped') return t.finishedSkipped
  return t.finishedRecorded(outcome.takes.reduce((sum, take) => sum + take.length, 0))
}
