// Microphone capture via getUserMedia + Web Audio AnalyserNode.

/** Analysis frame length in samples (~43 ms at 48 kHz; enough periods for C2 ≈ 65 Hz). */
export const FRAME_LENGTH = 2048

export type MicErrorKind =
  | 'insecure'
  | 'unsupported'
  | 'denied'
  | 'no-device'
  | 'busy'
  | 'ended'
  | 'unknown'

export class MicError extends Error {
  readonly kind: MicErrorKind
  constructor(kind: MicErrorKind, cause?: unknown) {
    super(`Microphone error: ${kind}`, { cause })
    this.name = 'MicError'
    this.kind = kind
  }
}

export interface MicSession {
  readonly audioContext: AudioContext
  readonly analyser: AnalyserNode
  readonly stream: MediaStream
  /** Stop all tracks and close the audio context (removes the browser's mic indicator). */
  stop(): Promise<void>
}

function toMicError(err: unknown): MicError {
  if (err instanceof MicError) return err
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return new MicError('denied', err)
      case 'NotFoundError':
      case 'OverconstrainedError':
        return new MicError('no-device', err)
      case 'NotReadableError':
      case 'AbortError':
        return new MicError('busy', err)
    }
  }
  return new MicError('unknown', err)
}

/**
 * Start capturing the microphone. Must be called from a user gesture (click):
 * the AudioContext is created synchronously before any await so iOS Safari allows it to run.
 */
export async function startMic(): Promise<MicSession> {
  if (!window.isSecureContext) throw new MicError('insecure')
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
    throw new MicError('unsupported')
  }

  const audioContext = new AudioContext()
  // Resume while still inside the click gesture; iOS may refuse it after the permission prompt.
  const gestureResume = audioContext.resume().catch(() => undefined)
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        // Call-oriented processing distorts singing; turn it off (SPEC-01 §2).
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    })
  } catch (err) {
    void audioContext.close()
    throw toMicError(err)
  }

  try {
    await gestureResume
    if (audioContext.state !== 'running') {
      // Fallback: retry, but never hang the UI waiting for it.
      await Promise.race([audioContext.resume(), new Promise((resolve) => setTimeout(resolve, 1000))])
    }
    if (audioContext.state !== 'running') throw new MicError('ended')
    const source = audioContext.createMediaStreamSource(stream)
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = FRAME_LENGTH
    source.connect(analyser)

    let stopped = false
    return {
      audioContext,
      analyser,
      stream,
      async stop() {
        if (stopped) return
        stopped = true
        source.disconnect()
        for (const track of stream.getTracks()) track.stop()
        await audioContext.close()
      },
    }
  } catch (err) {
    for (const track of stream.getTracks()) track.stop()
    void audioContext.close()
    throw toMicError(err)
  }
}
