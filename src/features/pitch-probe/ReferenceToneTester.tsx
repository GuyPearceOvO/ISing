// /debug only: play the voice test's reference tone at a few pitches to check loudness on a phone.
// Press 开始 on the probe first to hear it with the mic open (phones may route audio differently then).
import { useEffect, useRef } from 'react'
import { playReferenceTone } from '../../audio/reference-tone'
import { midiToHz, midiToNoteName } from '../../domain/music/pitch'
import { zhCN as t } from '../../lib/i18n/zh-CN'

const TEST_NOTES_MIDI = [43, 48, 52, 57, 60, 64, 69] // G2 C3 E3 A3 C4 E4 A4
const TEST_TONE_MS = 1000

export function ReferenceToneTester() {
  const contextRef = useRef<AudioContext | null>(null)

  useEffect(
    () => () => {
      void contextRef.current?.close()
      contextRef.current = null
    },
    [],
  )

  const play = (pitchMidi: number) => {
    // Created on the first click (user gesture) so mobile browsers allow audio.
    contextRef.current ??= new AudioContext()
    const audioContext = contextRef.current
    void audioContext.resume()
    playReferenceTone(audioContext, midiToHz(pitchMidi), TEST_TONE_MS)
  }

  return (
    <section className="rounded-2xl border border-line bg-white/60 p-4 dark:bg-white/5">
      <h2 className="text-sm font-medium text-muted">{t.toneTesterTitle}</h2>
      <p className="mt-1 text-xs text-muted">{t.toneTesterHint}</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {TEST_NOTES_MIDI.map((pitchMidi) => (
          <button
            key={pitchMidi}
            type="button"
            onClick={() => play(pitchMidi)}
            className="min-h-11 rounded-full border border-primary text-sm font-medium text-primary-text active:bg-primary/10"
          >
            {midiToNoteName(pitchMidi)}
          </button>
        ))}
      </div>
    </section>
  )
}
