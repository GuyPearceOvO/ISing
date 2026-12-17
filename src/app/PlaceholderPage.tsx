// Temporary page for routes whose content arrives in later SPEC-02 steps.
import { Link } from 'react-router'
import { zhCN as t } from '../lib/i18n/zh-CN'
import { PageShell } from './PageShell'

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <PageShell title={title}>
      <p className="text-muted">{t.placeholderNote}</p>
      <Link to="/" className="inline-flex min-h-11 items-center text-primary-text">
        {t.backHome}
      </Link>
    </PageShell>
  )
}
