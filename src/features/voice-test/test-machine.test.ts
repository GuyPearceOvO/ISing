import { describe, expect, it } from 'vitest'
import type { VoiceFrame } from '../../domain/voice/analyze'
import { INITIAL_TEST_STATE, SEGMENTS, testReducer, type TestAction, type TestState } from './test-machine'

const frames = (count: number): VoiceFrame[] =>
  Array.from({ length: count }, (_, i) => ({ tMs: i * 16, freqHz: 220, clarity: 0.95, volumeDb: -20 }))

const run = (actions: TestAction[], from: TestState = INITIAL_TEST_STATE) => actions.reduce(testReducer, from)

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

  it('skip marks the segment and moves on; skipping all finishes', () => {
    const state = run([{ type: 'skip' }, { type: 'skip' }, { type: 'skip' }])
    expect(state.phase).toBe('finished')
    expect(state.outcomes).toEqual({
      'low-glide': { status: 'skipped' },
      'high-glide': { status: 'skipped' },
      sustain: { status: 'skipped' },
    })
  })

  it('ignores actions that do not fit the current phase', () => {
    expect(testReducer(INITIAL_TEST_STATE, { type: 'next' })).toBe(INITIAL_TEST_STATE)
    expect(testReducer(INITIAL_TEST_STATE, { type: 'take-done', frames: frames(1) })).toBe(INITIAL_TEST_STATE)
    const recording = testReducer(INITIAL_TEST_STATE, { type: 'start' })
    expect(testReducer(recording, { type: 'skip' })).toBe(recording)
    expect(testReducer(recording, { type: 'start' })).toBe(recording)
  })
})
