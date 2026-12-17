import { describe, expect, it } from 'vitest'
import type { VoiceFrame } from '../../domain/voice/analyze'
import {
  INITIAL_TEST_STATE,
  SEGMENTS,
  takeStages,
  testReducer,
  type TestAction,
  type TestState,
} from './test-machine'

const frames = (count: number): VoiceFrame[] =>
  Array.from({ length: count }, (_, i) => ({ tMs: i * 16, freqHz: 220, clarity: 0.95, volumeDb: -20 }))

const run = (actions: TestAction[], from: TestState = INITIAL_TEST_STATE) => actions.reduce(testReducer, from)

describe('takeStages', () => {
  const [lowGlide, , sustain] = SEGMENTS
  it('glides only sing, 10 s', () => {
    expect(takeStages(lowGlide, 0)).toEqual([
      { stage: 'countdown', durationMs: 3_000 },
      { stage: 'sing', durationMs: 10_000 },
    ])
  })
  it('first sustained note: tone 1 s, countdown 3 s, sing 3 s (no rest before it)', () => {
    expect(takeStages(sustain, 0)).toEqual([
      { stage: 'listen', durationMs: 1_000 },
      { stage: 'countdown', durationMs: 3_000 },
      { stage: 'sing', durationMs: 3_000 },
    ])
  })
  it('later notes start with a 2 s rest to breathe', () => {
    expect(takeStages(sustain, 1).map((s) => s.stage)).toEqual(['rest', 'listen', 'countdown', 'sing'])
    expect(takeStages(sustain, 2)[0]).toEqual({ stage: 'rest', durationMs: 2_000 })
  })
})

describe('testReducer', () => {
  it('starts at the first segment intro', () => {
    expect(INITIAL_TEST_STATE).toMatchObject({ segmentIndex: 0, phase: 'intro' })
    expect(SEGMENTS.map((s) => s.id)).toEqual(['low-glide', 'high-glide', 'sustain'])
  })

  it('walks through all three segments to finished', () => {
    const state = run([
      { type: 'start' },
      { type: 'take-done', frames: frames(600) },
      { type: 'next' },
      { type: 'start' },
      { type: 'take-done', frames: frames(600) },
      { type: 'next' },
      { type: 'start' },
      { type: 'take-done', frames: frames(300) },
      { type: 'take-done', frames: frames(300) },
      { type: 'take-done', frames: frames(300) },
      { type: 'next' },
    ])
    expect(state.phase).toBe('finished')
    expect(state.outcomes['low-glide']).toMatchObject({ status: 'recorded' })
    expect(state.outcomes['high-glide']).toMatchObject({ status: 'recorded' })
    const sustain = state.outcomes.sustain
    expect(sustain?.status === 'recorded' && sustain.takes.map((t) => t.length)).toEqual([300, 300, 300])
  })

  it('keeps recording until every sustain take is done', () => {
    const atSustain: TestState = { ...INITIAL_TEST_STATE, segmentIndex: 2 }
    const afterTwo = run(
      [{ type: 'start' }, { type: 'take-done', frames: frames(10) }, { type: 'take-done', frames: frames(10) }],
      atSustain,
    )
    expect(afterTwo).toMatchObject({ phase: 'recording', takeIndex: 2 })
    expect(testReducer(afterTwo, { type: 'take-done', frames: frames(10) }).phase).toBe('review')
  })

  it('retry from review discards the segment and returns to its intro', () => {
    const state = run([{ type: 'start' }, { type: 'take-done', frames: frames(5) }, { type: 'retry' }])
    expect(state).toMatchObject({ segmentIndex: 0, phase: 'intro', takes: [] })
    expect(state.outcomes['low-glide']).toBeUndefined()
  })

  it('retry while recording a sustain take restarts the whole segment', () => {
    const atSustain: TestState = { ...INITIAL_TEST_STATE, segmentIndex: 2 }
    const state = run([{ type: 'start' }, { type: 'take-done', frames: frames(5) }, { type: 'retry' }], atSustain)
    expect(state).toMatchObject({ segmentIndex: 2, phase: 'intro', takeIndex: 0, takes: [] })
  })

  it('glides cannot be skipped', () => {
    expect(testReducer(INITIAL_TEST_STATE, { type: 'skip' })).toBe(INITIAL_TEST_STATE)
    const atHighGlide: TestState = { ...INITIAL_TEST_STATE, segmentIndex: 1 }
    expect(testReducer(atHighGlide, { type: 'skip' })).toBe(atHighGlide)
  })

  it('the sustain segment can be skipped, which finishes the test', () => {
    const atSustain: TestState = { ...INITIAL_TEST_STATE, segmentIndex: 2 }
    const state = testReducer(atSustain, { type: 'skip' })
    expect(state.phase).toBe('finished')
    expect(state.outcomes.sustain).toEqual({ status: 'skipped' })
  })

  it('redo from the sustain intro goes back to ①, then "next" returns to ③ without redoing ②', () => {
    const atSustain = run([
      { type: 'start' },
      { type: 'take-done', frames: frames(5) },
      { type: 'next' },
      { type: 'start' },
      { type: 'take-done', frames: frames(600) },
      { type: 'next' },
    ])
    expect(atSustain).toMatchObject({ segmentIndex: 2, phase: 'intro' })

    const backAtLow = testReducer(atSustain, { type: 'redo', segmentIndex: 0 })
    expect(backAtLow).toMatchObject({ segmentIndex: 0, phase: 'intro' })
    expect(backAtLow.outcomes['low-glide']).toBeUndefined()
    expect(backAtLow.outcomes['high-glide']).toMatchObject({ status: 'recorded' })

    const again = run([{ type: 'start' }, { type: 'take-done', frames: frames(600) }, { type: 'next' }], backAtLow)
    expect(again).toMatchObject({ segmentIndex: 2, phase: 'intro' })
  })

  it('redo only goes backwards and only from intro or review', () => {
    expect(testReducer(INITIAL_TEST_STATE, { type: 'redo', segmentIndex: 2 })).toBe(INITIAL_TEST_STATE)
    const recording = testReducer(INITIAL_TEST_STATE, { type: 'start' })
    expect(testReducer(recording, { type: 'redo', segmentIndex: 0 })).toBe(recording)
  })

  it('ignores actions that do not fit the current phase', () => {
    expect(testReducer(INITIAL_TEST_STATE, { type: 'next' })).toBe(INITIAL_TEST_STATE)
    expect(testReducer(INITIAL_TEST_STATE, { type: 'take-done', frames: frames(1) })).toBe(INITIAL_TEST_STATE)
    const atSustain: TestState = { ...INITIAL_TEST_STATE, segmentIndex: 2 }
    const recording = testReducer(atSustain, { type: 'start' })
    expect(testReducer(recording, { type: 'skip' })).toBe(recording)
    expect(testReducer(recording, { type: 'start' })).toBe(recording)
  })
})

describe('silent countdown frames', () => {
  it('only the glides measure noise in their countdown', () => {
    expect(SEGMENTS.filter((s) => s.silentCountdown).map((s) => s.id)).toEqual(['low-glide', 'high-glide'])
  })

  it('keeps silent frames per take for review and clears them on retry', () => {
    const recorded = run([{ type: 'start' }, { type: 'take-done', frames: frames(600), silentFrames: frames(90) }])
    expect(recorded.phase).toBe('review')
    expect(recorded.silentTakes.map((t) => t.length)).toEqual([90])
    expect(testReducer(recorded, { type: 'retry' }).silentTakes).toEqual([])
    expect(testReducer(recorded, { type: 'next' }).silentTakes).toEqual([])
  })

  it('stores an empty list when a take has no silent frames', () => {
    const state = run([{ type: 'start' }, { type: 'take-done', frames: frames(600) }])
    expect(state.silentTakes).toEqual([[]])
  })
})
