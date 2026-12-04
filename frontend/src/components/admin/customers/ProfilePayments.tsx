import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { formatDateTime } from '@/lib/format'
import type { CustomerMetrics, CustomerProfile } from '@/types'
import { Section, StatCard } from './shared'
import { money } from './utils'
import { useAdminT } from '@/store/adminLangStore'

export function ProfilePayments({
  profile,
  metrics,
  lifetime,
}: {
  profile: CustomerProfile
  metrics: CustomerMetrics
  lifetime: CustomerMetrics | null
}) {
  const tr = useAdminT()
  const p = metrics.payments
  const life = (v: number) => (lifetime ? tr('ppl.allTimeValue', { value: money(v) }) : undefined)
  const L = lifetime?.payments

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        <StatCard label={tr('cust.paid')} value={money(p.totalPaid)} hint={L ? life(L.totalPaid) : undefined} />
        <StatCard label={tr('ppl.pay.depositsPaid')} value={money(p.depositsReceived)} hint={L ? life(L.depositsReceived) : undefined} />
        <StatCard label={tr('ppl.pay.depositsDue')} value={money(p.depositsAwaiting)} />
        <StatCard label={tr('ppl.pay.dueOnDelivery')} value={money(p.dueOnDelivery)} />
        <StatCard label={tr('cust.calc.toCollect')} value={money(p.toCollect)} />
        <StatCard label={tr('ppl.pay.refunded')} value={money(p.refunds)} hint={L ? life(L.refunds) : undefined} />
        <StatCard label={tr('ppl.pay.codOrders')} value={p.codOrders} />
        <StatCard
          label={tr('ppl.pay.methods')}
          value={
            p.methods.length ? (
              <span className="flex flex-wrap gap-1">
                {p.methods.map((m) => (
                  <Badge key={m} variant="muted">
                    {m}
                  </Badge>
                ))}
              </span>
            ) : (
              '—'
            )
          }
        />
      </div>

      <Section title={tr('ppl.pay.refunds', { count: profile.refunds.length })}>
        {profile.refunds.length ? (
          <ul className="divide-y divide-[var(--border)]">
            {profile.refunds.map((r, i) => (
              <li key={`${r.orderId}-${i}`} className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                <div className="min-w-0">
                  <p>
                    <Link to={`/admin/orders/${r.orderId}`} className="font-medium hover:text-[var(--brand-text)]">
                      #{r.orderNumber}
                    </Link>{' '}
                    <span className="text-xs text-[var(--fg-muted)]">{formatDateTime(r.at)}</span>
                  </p>
                  <p className="mt-0.5 break-words text-[var(--fg-muted)]">{r.reason || tr('ppl.pay.noReason')}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-medium text-[var(--danger)]">−{money(r.amount)}</span>
                  <Badge variant={r.itemsReturned ? 'brand' : 'muted'}>
                    {r.itemsReturned ? tr('ppl.pay.itemsReturned') : tr('ppl.pay.itemsKept')}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('ppl.pay.noRefunds')}</p>
        )}
      </Section>
    </div>
  )
}
