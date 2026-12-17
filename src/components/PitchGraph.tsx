// Scrolling pitch curve on a canvas: x = last 8 s, y = C2..C6 (MIDI 36..84).
import { useEffect, useRef, type RefObject } from 'react'
import { midiToNoteName } from '../domain/music/pitch'
import { HISTORY_WINDOW_MS, type HistoryPoint } from '../features/pitch-probe/use-pitch-probe'

const MIN_MIDI = 36 // C2
const MAX_MIDI = 84 // C6
/** Points further apart than this are not joined (treated as a gap). */
const MAX_JOIN_GAP_MS = 120
const LABEL_WIDTH_PX = 28

interface PitchGraphProps {
  historyRef: RefObject<HistoryPoint[]>
  running: boolean
}

function readColors() {
  const style = getComputedStyle(document.documentElement)
  const read = (name: string) => style.getPropertyValue(name).trim()
  return {
    primary: read('--color-primary'),
    line: read('--color-line'),
    muted: read('--color-muted'),
  }
}

export function PitchGraph({ historyRef, running }: PitchGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Right edge time; frozen when stopped so the last curve stays visible.
  const nowMsRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let colors = readColors()
    let widthPx = 0
    let heightPx = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      widthPx = rect.width
      heightPx = rect.height
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      colors = readColors()
      if (!running) draw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const onTheme = () => {
      colors = readColors()
      if (!running) draw()
    }
    darkQuery.addEventListener('change', onTheme)

    const yOf = (pitchMidi: number) =>
      heightPx - ((pitchMidi - MIN_MIDI) / (MAX_MIDI - MIN_MIDI)) * heightPx
    const plotWidthPx = () => widthPx - LABEL_WIDTH_PX
    const xOf = (tMs: number) =>
      LABEL_WIDTH_PX + plotWidthPx() - ((nowMsRef.current - tMs) / HISTORY_WINDOW_MS) * plotWidthPx()

    const draw = () => {
      if (running) nowMsRef.current = performance.now()
      ctx.clearRect(0, 0, widthPx, heightPx)

      // Semitone grid; C lines stronger with labels.
      ctx.font = '10px system-ui, sans-serif'
      ctx.textBaseline = 'middle'
      for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi++) {
        const y = Math.round(yOf(midi)) + 0.5
        const isC = midi % 12 === 0
        ctx.strokeStyle = colors.line
        ctx.globalAlpha = isC ? 1 : 0.45
        ctx.lineWidth = isC ? 1 : 0.5
        ctx.beginPath()
        ctx.moveTo(LABEL_WIDTH_PX, y)
        ctx.lineTo(widthPx, y)
        ctx.stroke()
        if (isC) {
          ctx.globalAlpha = 1
          ctx.fillStyle = colors.muted
          ctx.fillText(midiToNoteName(midi), 2, Math.min(Math.max(y, 6), heightPx - 6))
        }
      }
      ctx.globalAlpha = 1

      // Pitch line, clipped to the plot area (right of the labels).
      ctx.save()
      ctx.beginPath()
      ctx.rect(LABEL_WIDTH_PX, 0, plotWidthPx(), heightPx)
      ctx.clip()
      ctx.strokeStyle = colors.primary
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.beginPath()
      let prev: HistoryPoint | null = null
      for (const point of historyRef.current) {
        if (point.pitchMidi === null) {
          prev = null
          continue
        }
        const x = xOf(point.tMs)
        const y = yOf(point.pitchMidi)
        if (prev && prev.pitchMidi !== null && point.tMs - prev.tMs <= MAX_JOIN_GAP_MS) {
          ctx.lineTo(x, y)
        } else {
          ctx.moveTo(x, y)
          ctx.lineTo(x + 0.01, y) // visible dot for isolated frames
        }
        prev = point
      }
      ctx.stroke()
      ctx.restore()

      if (running) rafId = requestAnimationFrame(draw)
    }

    resize()
    if (running) draw()

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      darkQuery.removeEventListener('change', onTheme)
    }
  }, [historyRef, running])

  return <canvas ref={canvasRef} className="block h-56 w-full" aria-hidden="true" />
}
