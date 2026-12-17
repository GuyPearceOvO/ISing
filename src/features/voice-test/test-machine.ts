// Voice test flow as a pure reducer: intro -> recording -> review -> next segment ... -> finished.
// Timing (countdowns, mic frames) lives in the page; this file only decides what comes next.
import type { VoiceFrame } from '../../domain/voice/analyze'

export type SegmentId = 'low-glide' | 'high-glide' | 'sustain'

export interface SegmentSpec {
  id: SegmentId
  /** Number of takes recorded back to back after one "start" press (sustain: one take per note). */
  takeCount: number
  /** Rest before every take except the first (time to breathe between sustained notes). */
  restMs: number
  /** Reference tone before each take (the tone itself is added in SPEC-02 step 4). */
  listenMs: number
  /** "3, 2, 1" countdown before singing. */
  countdownMs: number
  /** Singing time; only these frames are recorded. */
  takeDurationMs: number
  /** Glides cannot be skipped: without them there is no range (GU, 2026-12-17). */
  skippable: boolean
  /**
   * The user is asked to stay silent during the countdown, and its frames are used to detect a noisy
   * room (SPEC-02 P1). Glides only: in the sustain segment the countdown follows the reference tone,
   * whose echo or the user's humming along would read as noise.
   */
  silentCountdown: boolean
}

/**
 * Low glide 10 s, high glide 10 s (SPEC-02 §3), each after a silent 3-2-1 countdown that measures
 * room noise (GU, 2026-12-17).
 * Sustained notes, changed by GU on 2026-12-17 so beginners don't run out of breath:
 * tone 1 s -> countdown 3-2-1 -> sing 3 s -> rest 2 s -> next note.
 */
export const SEGMENTS: readonly SegmentSpec[] = [
  {
    id: 'low-glide',
    takeCount: 1,
    restMs: 0,
    listenMs: 0,
    countdownMs: 3_000,
    takeDurationMs: 10_000,
    skippable: false,
    silentCountdown: true,
  },
  {
    id: 'high-glide',
    takeCount: 1,
    restMs: 0,
    listenMs: 0,
    countdownMs: 3_000,
    takeDurationMs: 10_000,
    skippable: false,
    silentCountdown: true,
  },
  {
    id: 'sustain',
    takeCount: 3,
    restMs: 2_000,
    listenMs: 1_000,
    countdownMs: 3_000,
    takeDurationMs: 3_000,
    skippable: true,
    silentCountdown: false,
  },
]

export type TakeStage = 'rest' | 'listen' | 'countdown' | 'sing'

/** Timed stages of one take, in order; zero-length stages are left out. */
export function takeStages(segment: SegmentSpec, takeIndex: number): { stage: TakeStage; durationMs: number }[] {
  const stages: { stage: TakeStage; durationMs: number }[] = [
    { stage: 'rest', durationMs: takeIndex > 0 ? segment.restMs : 0 },
    { stage: 'listen', durationMs: segment.listenMs },
    { stage: 'countdown', durationMs: segment.countdownMs },
    { stage: 'sing', durationMs: segment.takeDurationMs },
  ]
  return stages.filter((s) => s.durationMs > 0)
}

export type SegmentOutcome =
  | { status: 'skipped' }
  /** One frame list per take (glides: 1, sustain: 3). */
  | { status: 'recorded'; takes: VoiceFrame[][] }

export type TestPhase = 'intro' | 'recording' | 'review' | 'finished'

export interface TestState {
  segmentIndex: number
  phase: TestPhase
  /** Take being recorded within the current segment. */
  takeIndex: number
  /** Takes finished so far in the current segment. */
  takes: VoiceFrame[][]
  /** Silent-countdown frames of those takes (empty lists when the segment has no silent countdown). */
  silentTakes: VoiceFrame[][]
  outcomes: Partial<Record<SegmentId, SegmentOutcome>>
}

export type TestAction =
  | { type: 'start' }
  | { type: 'take-done'; frames: VoiceFrame[]; silentFrames?: VoiceFrame[] }
  | { type: 'next' }
  | { type: 'retry' }
  | { type: 'skip' }
  /** Go back to an earlier segment's intro and record it again (e.g. "重来①" from the sustain intro). */
  | { type: 'redo'; segmentIndex: number }

export const INITIAL_TEST_STATE: TestState = {
  segmentIndex: 0,
  phase: 'intro',
  takeIndex: 0,
  takes: [],
  silentTakes: [],
  outcomes: {},
}

export function currentSegment(state: TestState): SegmentSpec {
  return SEGMENTS[Math.min(state.segmentIndex, SEGMENTS.length - 1)]
}

/**
 * Move to the next segment that has no outcome yet (so redoing ① does not force redoing ②),
 * or finish when every segment has one.
 */
function advance(state: TestState, outcomes: TestState['outcomes']): TestState {
  let segmentIndex = state.segmentIndex + 1
  while (segmentIndex < SEGMENTS.length && outcomes[SEGMENTS[segmentIndex].id]) segmentIndex++
  return {
    segmentIndex,
    phase: segmentIndex >= SEGMENTS.length ? 'finished' : 'intro',
    takeIndex: 0,
    takes: [],
    silentTakes: [],
    outcomes,
  }
}

export function testReducer(state: TestState, action: TestAction): TestState {
  const segment = currentSegment(state)
  switch (action.type) {
    case 'start':
      if (state.phase !== 'intro') return state
      return { ...state, phase: 'recording', takeIndex: 0, takes: [], silentTakes: [] }

    case 'take-done': {
      if (state.phase !== 'recording') return state
      const takes = [...state.takes, action.frames]
      const silentTakes = [...state.silentTakes, action.silentFrames ?? []]
      if (takes.length < segment.takeCount) {
        return { ...state, takes, silentTakes, takeIndex: takes.length }
      }
      return {
        ...state,
        phase: 'review',
        takes,
        silentTakes,
        outcomes: { ...state.outcomes, [segment.id]: { status: 'recorded', takes } },
      }
    }

    case 'next':
      if (state.phase !== 'review') return state
      return advance(state, state.outcomes)

    case 'retry': {
      if (state.phase !== 'recording' && state.phase !== 'review') return state
      const outcomes = { ...state.outcomes }
      delete outcomes[segment.id]
      return { ...state, phase: 'intro', takeIndex: 0, takes: [], silentTakes: [], outcomes }
    }

    case 'skip':
      if (state.phase !== 'intro' || !segment.skippable) return state
      return advance(state, { ...state.outcomes, [segment.id]: { status: 'skipped' } })

    case 'redo': {
      const target = SEGMENTS[action.segmentIndex]
      if (!target || action.segmentIndex > state.segmentIndex) return state
      if (state.phase !== 'intro' && state.phase !== 'review') return state
      const outcomes = { ...state.outcomes }
      delete outcomes[target.id]
      return { segmentIndex: action.segmentIndex, phase: 'intro', takeIndex: 0, takes: [], silentTakes: [], outcomes }
    }
  }
}
