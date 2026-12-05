/** Result figures of Admin → Ads & campaigns: the big totals row (Figure) and the small row on campaign cards / platform rows (MiniResults) */
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import { roasLabel } from '@/lib/adTracking'
import type { AdResults } from '@/types/ads'
import { useAdminT } from '@/store/adminLangStore'
import { roasTone } from './adsHelpers'

/** One figure of the results row */
export function Figure({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:p-4">
      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-[var(--fg-muted)]">{label}</p>
      <p
        className={cn(
          'mt-1 truncate font-display text-lg font-semibold tabular-nums sm:text-2xl',
          tone === 'good' && 'text-[var(--success)]',
          tone === 'bad' && 'text-[var(--danger)]'
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] leading-snug text-[var(--fg-muted)]">{hint}</p> : null}
    </div>
  )
}

/** Spent · orders · revenue · cost per order · return, small (a campaign card, a platform row) */
export function MiniResults({ r }: { r: AdResults }) {
  const tr = useAdminT()
  const cells: [string, string, string?][] = [
    [tr('money.ads.spent'), formatCurrency(r.spent)],
    [tr('money.tab.orders'), String(r.orders)],
    [tr('money.an.revenue'), formatCurrency(r.revenue)],
    [tr('money.ads.perOrder'), r.costPerOrder === null ? '—' : formatCurrency(r.costPerOrder)],
    [tr('money.ads.for1'), roasLabel(r.roas), roasTone(r)],
  ]
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2 sm:grid-cols-5">
      {cells.map(([label, value, tone]) => (
        <div key={label} className="min-w-0">
          <dt className="truncate text-[10px] font-medium uppercase tracking-wide text-[var(--fg-muted)]">{label}</dt>
          <dd
            className={cn(
              'truncate text-sm font-semibold tabular-nums',
              tone === 'good' && 'text-[var(--success)]',
              tone === 'bad' && 'text-[var(--danger)]'
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
