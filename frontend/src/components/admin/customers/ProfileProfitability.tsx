import type { ReactNode } from 'react'
import type { CustomerMetrics, SalesBlock } from '@/types'
import { ProfitText, Section } from './shared'
import { money, pct } from './utils'
import { useAdminT } from '@/store/adminLangStore'

function Row({ label, children, strong, note }: { label: string; children: ReactNode; strong?: boolean; note?: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3 border-t border-[var(--border)] py-2 text-sm first:border-t-0">
      <dt className={strong ? 'font-medium' : 'text-[var(--fg-muted)]'}>
        {label}
        {note ? <span className="block text-[11px] font-normal text-[var(--fg-muted)]">{note}</span> : null}
      </dt>
      <dd className={`text-end whitespace-nowrap ${strong ? 'font-semibold' : ''}`}>{children}</dd>
    </div>
  )
}

function Breakdown({ s, shipping }: { s: SalesBlock; shipping?: number }) {
  const tr = useAdminT()
  return (
    <dl>
      <Row label={tr('ppl.pr.grossSales')}>{money(s.grossSales)}</Row>
      <Row label={tr('ppl.pr.wsDiscount')}>−{money(s.wholesaleDiscounts)}</Row>
      <Row label={tr('ppl.pr.coupons')}>−{money(s.couponDiscounts)}</Row>
      <Row label={tr('ppl.pr.refunds')}>−{money(s.refunds)}</Row>
      <Row label={tr('cust.netSales')} strong>
        {money(s.netSales)}
      </Row>
      <Row label={tr('ppl.pr.cost')}>{s.grossProfit === null ? '—' : money(s.cogs)}</Row>
      <Row label={tr('cust.grossProfit')} strong>
        <ProfitText value={s.grossProfit} missing={s.ordersMissingCost} />
      </Row>
      <Row label={tr('cust.calc.margin')}>
        <ProfitText value={s.margin} missing={0} format={pct} />
      </Row>
      <Row label={tr('ppl.pr.perOrder')}>
        <ProfitText value={s.profitPerOrder} missing={0} />
      </Row>
      {shipping !== undefined ? (
        <Row label={tr('ppl.pr.shipping')} note={tr('ppl.pr.notInSales')}>
          {money(shipping)}
        </Row>
      ) : null}
    </dl>
  )
}

function ChannelCard({ title, s }: { title: string; s: SalesBlock }) {
  const tr = useAdminT()
  return (
    <div className="min-w-0 rounded-xl bg-[var(--bg-muted)] p-3">
      <p className="text-sm font-medium">{title}</p>
      <dl className="mt-2">
        <Row label={tr('ppl.col.orders')}>{s.orders}</Row>
        <Row label={tr('ppl.pr.completed')}>{s.completedOrders}</Row>
        <Row label={tr('cust.netSales')}>{money(s.netSales)}</Row>
        <Row label={tr('cust.grossProfit')}>
          <ProfitText value={s.grossProfit} missing={s.ordersMissingCost} />
        </Row>
        <Row label={tr('cust.avgOrder')}>{money(s.averageOrderValue)}</Row>
      </dl>
    </div>
  )
}

export function ProfileProfitability({
  metrics,
  lifetime,
}: {
  metrics: CustomerMetrics
  lifetime: CustomerMetrics
}) {
  const tr = useAdminT()
  if (!lifetime.profitVisible) {
    return (
      <p className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 text-sm text-[var(--fg-muted)]">
        {tr('ppl.pr.limited')}
      </p>
    )
  }

  const hasPeriod = metrics !== lifetime
  const missing = metrics.sales.grossProfit === null && metrics.sales.ordersMissingCost > 0

  return (
    <div className="min-w-0 space-y-4">
      {missing ? (
        <p className="rounded-xl bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-3 py-2 text-sm text-[var(--warning)]">
          {metrics.sales.ordersMissingCost === 1 ? tr('ppl.pr.noCostOne') : tr('ppl.pr.noCost', { count: metrics.sales.ordersMissingCost })}
        </p>
      ) : null}
      <div className={`grid min-w-0 gap-4 ${hasPeriod ? 'lg:grid-cols-2' : ''}`}>
        <Section title={hasPeriod ? tr('ppl.pr.thisPeriod') : tr('ppl.pr.profit')}>
          <Breakdown s={metrics.sales} shipping={metrics.sales.shippingCollected} />
        </Section>
        {hasPeriod ? (
          <Section title={tr('ppl.pr.allTime')}>
            <Breakdown s={lifetime.sales} shipping={lifetime.sales.shippingCollected} />
          </Section>
        ) : null}
      </div>
      <Section title={tr('ppl.pr.channels')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <ChannelCard title={tr('cust.retail')} s={metrics.channels.retail} />
          <ChannelCard title={tr('cust.wholesale')} s={metrics.channels.wholesale} />
        </div>
      </Section>
    </div>
  )
}
