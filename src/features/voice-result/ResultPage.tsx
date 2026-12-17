// /result: usable range and comfort zone on a piano strip, numbers, and sustained-note stability.
// Reads the latest result from localStorage; router state is the fallback when storage is unavailable.
import { Link, useLocation } from 'react-router'
import { PageShell } from '../../app/PageShell'
import { PianoRange } from '../../components/PianoRange'
import { midiToNoteName } from '../../domain/music/pitch'
import {
  STABLE_OFFSET_MAX_CENTS,
  STABLE_VOICED_RATIO_MIN,
  type SustainedNoteResult,
  type VoiceTestResult,
} from '../../domain/voice/analyze'
import { voiceAnimal } from '../../domain/voice/animal'
import { zhCN } from '../../lib/i18n/zh-CN'
import { loadLatestResult } from './result-storage'

const t = zhCN.result

const primaryButton =
  'flex min-h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95'
const card = 'rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5'

/** Router state shape passed by the test page. */
export interface ResultLocationState {
  result: VoiceTestResult
}

function isResultState(value: unknown): value is ResultLocationState {
  return typeof value === 'object' && value !== null && 'result' in value
}

export function ResultPage() {
  const location = useLocation()
  const stored = loadLatestResult()
  const result = stored?.result ?? (isResultState(location.state) ? location.state.result : null)

  if (!result) {
    return (
      <PageShell title={zhCN.resultTitle}>
        <p className="text-muted">{t.noResult}</p>
        <Link to="/test" className={`${primaryButton} mt-auto`}>
          {t.startTest}
        </Link>
      </PageShell>
    )
  }

  return (
    <PageShell title={zhCN.resultTitle} subtitle={stored ? t.testedAt(new Date(stored.testedAt)) : undefined}>
      <AnimalCard result={result} />
      {result.comfort && (
        <p className="text-lg leading-relaxed" data-testid="result-summary">
          {t.summary(midiToNoteName(result.comfort.lowMidi), midiToNoteName(result.comfort.highMidi))}
        </p>
      )}
      {result.range.ok ? <RangeCard result={result} /> : <p className={card}>{t.rangeInsufficient}</p>}
      {result.notes.length > 0 && <NotesCard notes={result.notes} />}
      <Link to="/test" className={`${primaryButton} mt-auto`}>
        {t.retest}
      </Link>
    </PageShell>
  )
}

function AnimalCard({ result }: { result: VoiceTestResult }) {
  const animal = voiceAnimal(result.comfort)
  if (!animal) return null
  const { emoji, name, description } = zhCN.animal.animals[animal]
  return (
    <section className={`${card} flex items-center gap-4`} data-testid="voice-animal" data-animal={animal}>
      <span className="text-6xl leading-none" aria-hidden="true">
        {emoji}
      </span>
      <div className="flex flex-col">
        <h2 className="text-xl font-semibold">{zhCN.animal.title(name)}</h2>
        <p className="text-lg">{description}</p>
        <p className="mt-1 text-xs text-muted">{zhCN.animal.note}</p>
      </div>
    </section>
  )
}

function RangeCard({ result }: { result: VoiceTestResult }) {
  if (!result.range.ok) return null
  const { lowMidi, highMidi } = result.range
  const { comfort } = result
  const rangeText = t.rangeLine(midiToNoteName(lowMidi), midiToNoteName(highMidi))
  const comfortText = comfort
    ? t.comfortLine(
        midiToNoteName(comfort.lowMidi),
        midiToNoteName(comfort.highMidi),
        t.span(comfort.highMidi - comfort.lowMidi),
      )
    : null

  return (
    <section className={card}>
      <PianoRange
        rangeLowMidi={lowMidi}
        rangeHighMidi={highMidi}
        comfortLowMidi={comfort?.lowMidi ?? null}
        comfortHighMidi={comfort?.highMidi ?? null}
        label={[rangeText, comfortText].filter(Boolean).join('，')}
      />
      <div className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1">
          <span className="inline-block size-3 rounded-sm bg-accent/30" aria-hidden="true" />
          {t.legendRange}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block size-3 rounded-sm bg-accent" aria-hidden="true" />
          {t.legendComfort}
        </span>
      </div>
      <p className="mt-4 text-lg font-semibold tabular-nums" data-testid="range-text">
        {rangeText}
      </p>
      {comfortText && (
        <p className="text-lg font-semibold tabular-nums" data-testid="comfort-text">
          {comfortText}
        </p>
      )}
      {comfort?.source === 'range-fallback' && (
        <p className="mt-2 text-sm text-muted" data-testid="comfort-fallback">
          {result.sustainSkipped ? t.fallbackSkipped : t.fallbackUnstable}
        </p>
      )}
    </section>
  )
}

function NotesCard({ notes }: { notes: SustainedNoteResult[] }) {
  return (
    <section className={card}>
      <h2 className="text-sm font-medium text-muted">{t.notesTitle}</h2>
      <ul className="mt-2 flex flex-col gap-3" data-testid="notes">
        {notes.map((note, i) => (
          <li key={i} className="flex items-baseline gap-3">
            <span className="w-10 shrink-0 text-lg font-semibold tabular-nums">{midiToNoteName(note.referenceMidi)}</span>
            <NoteStatus note={note} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function NoteStatus({ note }: { note: SustainedNoteResult }) {
  const { stats } = note
  if (!stats.ok) return <span className="text-muted">{t.noteInsufficient}</span>
  const stdCents = Math.round(stats.stdCents)
  const offsetCents = Math.round(stats.meanOffsetCents)

  let status: string
  if (stats.isStable) status = t.noteStable
  else if (stats.voicedRatio < STABLE_VOICED_RATIO_MIN) status = t.noteSparse
  else if (Math.abs(stats.meanOffsetCents) > STABLE_OFFSET_MAX_CENTS) status = offsetCents > 0 ? t.noteSharp : t.noteFlat
  else status = t.noteWobble // std >= STABLE_STD_MAX_CENTS

  return (
    <span className="flex flex-col">
      <span className={stats.isStable ? 'text-accent-text' : 'text-warn-text'}>{status}</span>
      <span className="text-sm text-muted tabular-nums">{t.noteDetails(stdCents, offsetCents)}</span>
    </span>
  )
}
