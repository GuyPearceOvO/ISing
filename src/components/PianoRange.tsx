// Piano keyboard strip C2..C6 showing the usable range (light) and the comfort zone (dark).
import { midiToNoteName } from '../domain/music/pitch'

const FIRST_MIDI = 36 // C2
const LAST_MIDI = 84 // C6
const WHITE_KEY_W = 10
const WHITE_KEY_H = 56
const BLACK_KEY_W = 6
const BLACK_KEY_H = 34
const LABEL_H = 14

/** Pitch classes of the white keys and their index within the octave (C D E F G A B). */
const WHITE_INDEX_BY_PC: Record<number, number> = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 }

interface PianoRangeProps {
  rangeLowMidi: number
  rangeHighMidi: number
  comfortLowMidi: number | null
  comfortHighMidi: number | null
  /** Accessible summary read instead of the drawing. */
  label: string
}

type KeyZone = 'comfort' | 'range' | 'none'

export function PianoRange({ rangeLowMidi, rangeHighMidi, comfortLowMidi, comfortHighMidi, label }: PianoRangeProps) {
  const zoneOf = (midi: number): KeyZone => {
    if (comfortLowMidi !== null && comfortHighMidi !== null && midi >= comfortLowMidi && midi <= comfortHighMidi) {
      return 'comfort'
    }
    return midi >= rangeLowMidi && midi <= rangeHighMidi ? 'range' : 'none'
  }

  const whiteKeys: { midi: number; x: number }[] = []
  const blackKeys: { midi: number; x: number }[] = []
  for (let midi = FIRST_MIDI; midi <= LAST_MIDI; midi++) {
    const pc = midi % 12
    const octave = Math.floor((midi - FIRST_MIDI) / 12)
    const whiteIndex = WHITE_INDEX_BY_PC[pc]
    if (whiteIndex !== undefined) {
      whiteKeys.push({ midi, x: (octave * 7 + whiteIndex) * WHITE_KEY_W })
    } else {
      // A black key sits on the boundary after the white key just below it.
      const whiteBelow = WHITE_INDEX_BY_PC[pc - 1]
      blackKeys.push({ midi, x: (octave * 7 + whiteBelow + 1) * WHITE_KEY_W - BLACK_KEY_W / 2 })
    }
  }
  const width = whiteKeys.length * WHITE_KEY_W

  const whiteFill: Record<KeyZone, string> = {
    comfort: 'fill-accent',
    range: 'fill-accent/30',
    none: 'fill-white dark:fill-neutral-200',
  }
  const blackFill: Record<KeyZone, string> = {
    comfort: 'fill-accent-text',
    range: 'fill-accent/60',
    none: 'fill-ink dark:fill-neutral-700',
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${WHITE_KEY_H + LABEL_H}`}
      className="block h-auto w-full"
      role="img"
      aria-label={label}
      data-testid="piano-range"
    >
      {whiteKeys.map(({ midi, x }) => (
        <rect
          key={midi}
          x={x + 0.25}
          y={0}
          width={WHITE_KEY_W - 0.5}
          height={WHITE_KEY_H}
          rx={1.5}
          className={`${whiteFill[zoneOf(midi)]} stroke-line`}
          strokeWidth={0.5}
          data-zone={zoneOf(midi)}
        />
      ))}
      {blackKeys.map(({ midi, x }) => (
        <rect
          key={midi}
          x={x}
          y={0}
          width={BLACK_KEY_W}
          height={BLACK_KEY_H}
          rx={1}
          className={blackFill[zoneOf(midi)]}
          data-zone={zoneOf(midi)}
        />
      ))}
      {whiteKeys
        .filter(({ midi }) => midi % 12 === 0)
        .map(({ midi, x }) => (
          <text
            key={midi}
            x={x + WHITE_KEY_W / 2}
            y={WHITE_KEY_H + 10}
            textAnchor="middle"
            className="fill-muted"
            fontSize={7}
          >
            {midiToNoteName(midi)}
          </text>
        ))}
    </svg>
  )
}
