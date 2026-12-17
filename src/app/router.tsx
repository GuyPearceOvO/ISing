// Route table: / home, /test voice test, /result result, /debug SPEC-01 pitch probe.
import { createBrowserRouter } from 'react-router'
import { PitchProbePage } from '../features/pitch-probe/PitchProbePage'
import { zhCN as t } from '../lib/i18n/zh-CN'
import { HomePage } from './HomePage'
import { PlaceholderPage } from './PlaceholderPage'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/test', element: <PlaceholderPage title={t.testTitle} /> },
  { path: '/result', element: <PlaceholderPage title={t.resultTitle} /> },
  { path: '/debug', element: <PitchProbePage /> },
])
