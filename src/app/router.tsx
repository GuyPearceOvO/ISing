// Route table: / home, /test voice test, /result result, /debug SPEC-01 pitch probe.
import { createBrowserRouter } from 'react-router'
import { PitchProbePage } from '../features/pitch-probe/PitchProbePage'
import { ResultPage } from '../features/voice-result/ResultPage'
import { VoiceTestPage } from '../features/voice-test/VoiceTestPage'
import { HomePage } from './HomePage'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/test', element: <VoiceTestPage /> },
  { path: '/result', element: <ResultPage /> },
  { path: '/debug', element: <PitchProbePage /> },
])
