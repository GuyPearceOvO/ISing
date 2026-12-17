import { Link } from 'react-router'
import { PianoRange } from '../components/PianoRange'
import { midiToNoteName } from '../domain/music/pitch'
import { voiceAnimal } from '../domain/voice/animal'
import { loadLatestResult, type StoredResult } from '../features/voice-result/result-storage'
import { zhCN as t } from '../lib/i18n/zh-CN'
import { PageShell } from './PageShell'

const primaryButton =
  'mt-auto flex min-h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95'

export function HomePage() {
  const latest = loadLatestResult()

  return (
    <PageShell title={t.homeTitle} subtitle={latest ? undefined : t.homeSubtitle}>
      {latest && <LatestResultCard stored={latest} />}
      <Link to="/test" className={primaryButton}>
        {latest ? t.homeRetest : t.homeStartTest}
      </Link>
    </PageShell>
  )
}

function LatestResultCard({ stored }: { stored: StoredResult }) {
  const { range, comfort } = stored.result
  const animal = voiceAnimal(comfort)
  const animalCopy = animal ? t.animal.animals[animal] : null
  return (
    <section className="rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5" data-testid="latest-result">
      <h2 className="text-sm font-medium text-muted">{t.homeLatestTitle}</h2>
      <p className="text-xs text-muted">{t.result.testedAt(new Date(stored.testedAt))}</p>
      {animalCopy && (
        <p className="mt-3 flex items-center gap-2 text-lg font-semibold" data-testid="home-voice-animal">
          <span className="text-3xl leading-none" aria-hidden="true">
            {animalCopy.emoji}
          </span>
          {t.animal.title(animalCopy.name)}
        </p>
      )}
      {range.ok ? (
        <>
          <div className="mt-3">
            <PianoRange
              rangeLowMidi={range.lowMidi}
              rangeHighMidi={range.highMidi}
              comfortLowMidi={comfort?.lowMidi ?? null}
              comfortHighMidi={comfort?.highMidi ?? null}
              label={t.result.rangeLine(midiToNoteName(range.lowMidi), midiToNoteName(range.highMidi))}
            />
          </div>
          <p className="mt-3 font-semibold tabular-nums">
            {t.result.rangeLine(midiToNoteName(range.lowMidi), midiToNoteName(range.highMidi))}
          </p>
          {comfort && (
            <p className="font-semibold tabular-nums">
              {t.result.comfortLine(
                midiToNoteName(comfort.lowMidi),
                midiToNoteName(comfort.highMidi),
                t.result.span(comfort.highMidi - comfort.lowMidi),
              )}
            </p>
          )}
        </>
      ) : (
        <p className="mt-2">{t.result.rangeInsufficient}</p>
      )}
      <Link
        to="/result"
        className="mt-3 inline-flex min-h-11 items-center font-medium text-accent-text underline underline-offset-4"
      >
        {t.homeViewResult}
      </Link>
    </section>
  )
}
