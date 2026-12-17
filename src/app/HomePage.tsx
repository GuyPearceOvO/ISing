import { Link } from 'react-router'
import { zhCN as t } from '../lib/i18n/zh-CN'
import { PageShell } from './PageShell'

export function HomePage() {
  return (
    <PageShell title={t.homeTitle} subtitle={t.homeSubtitle}>
      <Link
        to="/test"
        className="mt-auto flex min-h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-on-primary shadow-lg shadow-primary/30 active:brightness-95"
      >
        {t.homeStartTest}
      </Link>
    </PageShell>
  )
}
