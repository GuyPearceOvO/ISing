// SPEC-01 page: live note / Hz / cents, scrolling curve, session range, debug footer.
import { PitchGraph } from '../../components/PitchGraph'
import { midiToHz, midiToNoteName } from '../../domain/music/pitch'
import { zhCN as t } from '../../lib/i18n/zh-CN'
import { ReferenceToneTester } from './ReferenceToneTester'
import { usePitchProbe, type LiveReading } from './use-pitch-probe'

/** Within this many cents we call it "in tune" (display only). */
const IN_TUNE_CENTS = 10

function CentsBadge({ offCents }: { offCents: number }) {
  const rounded = Math.round(offCents)
  if (Math.abs(rounded) <= IN_TUNE_CENTS) {
    return (
      <span className="text-accent-text">
        ✓ {t.inTune} {rounded > 0 ? '+' : ''}
        {rounded} {t.cents}
      </span>
    )
  }
  const sharp = offCents > 0
  return (
    <span className="text-warn-text">
      {sharp ? '↑' : '↓'} {sharp ? t.sharp : t.flat} {sharp ? '+' : ''}
      {rounded} {t.cents}
    </span>
  )
}

function LiveDisplay({ live, running }: { live: LiveReading | null; running: boolean }) {
  return (
    <section
      className="rounded-2xl border border-line bg-white/60 p-6 text-center dark:bg-white/5"
      aria-live="polite"
    >
      <div className="text-7xl font-semibold tabular-nums tracking-tight" data-testid="note-name">
        {live ? midiToNoteName(live.noteMidi) : t.noPitch}
      </div>
      <div className="mt-2 h-7 text-xl text-muted tabular-nums" data-testid="freq-hz">
        {live ? `${live.freqHz.toFixed(1)} Hz` : ''}
      </div>
      <div className="mt-1 h-6 text-base tabular-nums" data-testid="cents">
        {live ? <CentsBadge offCents={live.offCents} /> : (
          <span className="text-muted">{running ? t.noPitchHint : t.idleHint}</span>
        )}
      </div>
    </section>
  )
}

export function PitchProbePage() {
  const { status, errorKind, live, range, debug, historyRef, start, stop, resetRange } = usePitchProbe()
  const running = status === 'running'

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-6 pb-32">
      <header>
        <h1 className="text-2xl font-semibold">{t.appTitle}</h1>
        <p className="text-sm text-muted">{t.appSubtitle}</p>
      </header>

      {errorKind && (
        <p
          role="alert"
          className="rounded-2xl border border-warn/50 bg-warn/10 p-4 text-sm leading-relaxed"
          data-testid="mic-error"
        >
          {t.errors[errorKind]}
        </p>
      )}

      <LiveDisplay live={live} running={running} />

      <section className="rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5">
        <h2 className="mb-2 text-sm font-medium text-muted">{t.graphTitle}</h2>
        <PitchGraph historyRef={historyRef} running={running} />
      </section>

      <section className="rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted">{t.rangeTitle}</h2>
          <button
            type="button"
            onClick={resetRange}
            className="min-h-11 rounded-full px-4 text-sm text-primary-text active:bg-primary/10"
          >
            {t.reset}
          </button>
        </div>
        {range ? (
          <dl className="mt-1 grid grid-cols-2 gap-2 tabular-nums" data-testid="range">
            {([
              [t.rangeLow, range.lowMidi],
              [t.rangeHigh, range.highMidi],
            ] as const).map(([label, pitchMidi]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-2xl font-semibold">
                  {midiToNoteName(pitchMidi)}
                  <span className="ml-2 text-sm font-normal text-muted">
                    {midiToHz(pitchMidi).toFixed(0)} Hz
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-1 text-sm text-muted">{t.rangeEmpty}</p>
        )}
      </section>

      <ReferenceToneTester />

      <details className="text-xs text-muted">
        <summary className="cursor-pointer py-2">{t.debugTitle}</summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums" data-testid="debug">
          <dt>{t.debugSampleRate}</dt>
          <dd>{debug ? `${debug.sampleRateHz} Hz` : '—'}</dd>
          <dt>{t.debugFrameLength}</dt>
          <dd>
            {debug
              ? `${debug.frameLength} (${((debug.frameLength / debug.sampleRateHz) * 1000).toFixed(1)} ms)`
              : '—'}
          </dd>
          <dt>{t.debugFps}</dt>
          <dd>{debug ? debug.framesPerSecond.toFixed(0) : '—'}</dd>
          <dt>{t.debugUa}</dt>
          <dd className="break-all">{navigator.userAgent}</dd>
        </dl>
      </details>

      {/* Main action in the thumb zone. */}
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-surface via-surface/95 to-transparent px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md">
          {running ? (
            <button
              type="button"
              onClick={() => void stop()}
              className="min-h-14 w-full rounded-full border-2 border-primary text-lg font-semibold text-primary-text active:bg-primary/10"
            >
              {t.stop}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void start()}
              disabled={status === 'starting'}
              className="min-h-14 w-full rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95 disabled:opacity-60"
            >
              {status === 'starting' ? t.starting : t.start}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
