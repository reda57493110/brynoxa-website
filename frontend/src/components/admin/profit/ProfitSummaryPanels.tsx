/** Admin → Profit summary panels under the KPIs: the money breakdown, what happened after delivery, sales per source. Used by pages/admin/Profit.tsx. */
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { originOf } from '@/lib/orderOrigin'
import { dayLabel } from '@/lib/salesBuckets'
import { formatCurrencyRounded } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { ProfitReport } from '@/types'
import { at } from '@/i18n/admin'
import type { AdminKey } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'
import { EXPENSE_LABEL, money, signed } from './profitFormat'

/** Where the money went: money in, each cost, what is left. */
export function Breakdown({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const t = r.totals
  const [open, setOpen] = useState(false)
  const line = (label: ReactNode, value: number, hint?: ReactNode, negative = true) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="min-w-0">
        <span>{label}</span>
        {hint ? <span className="block text-[11px] text-[var(--fg-muted)]">{hint}</span> : null}
      </dt>
      <dd className={cn('shrink-0 tabular-nums', negative && value > 0 && 'text-[var(--danger)]')}>
        {negative && value > 0 ? `−${money(value)}` : money(value)}
      </dd>
    </div>
  )
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] sm:rounded-2xl">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-3 text-start transition hover:bg-[var(--bg-muted)] sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{tr('money.bd.title')}</span>
          <span className="block text-xs text-[var(--fg-muted)]">{open ? tr('money.bd.openHint', { from: dayLabel(r.from), to: dayLabel(r.to) }) : tr('money.bd.closedHint')}</span>
        </span>
        <span className={cn('shrink-0 font-display text-base font-semibold tabular-nums', t.netProfit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>
          {signed(t.netProfit)}
        </span>
        <SiteIcon name="chevron-down" size={16} className={cn('shrink-0 text-[var(--fg-muted)] transition', open && 'rotate-180')} />
      </button>
      {open ? (
      <div className="space-y-3 border-t border-[var(--border)] px-3 py-3 sm:px-5 sm:py-4">
      <dl className="divide-y divide-[var(--border)] text-sm">
        {line(
          tr('money.bd.received'),
          t.moneyIn + (t.refundsAfterSale ?? 0),
          <>
            {tr(t.sales === 1 ? 'money.bd.sales.one' : 'money.bd.sales.many', { count: t.sales })}
            {t.shippingCharged > 0 ? tr('money.bd.inclShipping', { amount: money(t.shippingCharged) }) : ''}
            {t.moneyIn > t.salesValue ? tr('money.bd.deposits', { amount: money(t.moneyIn - t.salesValue) }) : ''}
          </>,
          false
        )}
        {line(tr('money.bd.productCost'), t.productCost + (t.stockBack ?? 0), tr('money.bd.productCostHint'))}
        {t.refundsAfterSale > 0
          ? line(tr('money.bd.givenBack'), t.refundsAfterSale, tr('money.bd.givenBackHint'))
          : null}
        {t.stockBack > 0
          ? line(tr('money.bd.cameBack'), t.stockBack, tr('money.bd.cameBackHint'), false)
          : null}
        {t.writeOffs > 0
          ? line(tr('money.bd.writeOffs'), t.writeOffs, tr('money.bd.writeOffsHint'))
          : null}
        {line(
          tr('money.bd.delivery'),
          t.delivery,
          <>
            {tr('money.bd.deliveryHint', { delivered: money(r.courierCosts.delivered), returned: money(r.courierCosts.returned) })}
          </>
        )}
        {t.fees > 0 ? line(tr('money.bd.fees'), t.fees, tr('money.bd.feesHint')) : null}
        {t.other > 0 ? line(tr('money.bd.other'), t.other, tr('money.bd.otherHint')) : null}
        {line(tr('money.bd.expenses'), t.expenses, r.expensesByCategory.map((c) => `${EXPENSE_LABEL[c.category]} ${formatCurrencyRounded(c.amount)}`).join(' · ') || tr('money.bd.expensesHint'))}
        <div className="flex items-baseline justify-between gap-3 pt-2.5">
          <dt className="font-semibold">{tr('money.bd.net')}</dt>
          <dd className={cn('font-display text-lg font-semibold tabular-nums', t.netProfit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>
            {signed(t.netProfit)}
          </dd>
        </div>
      </dl>
      {t.failed > 0 || t.open > 0 ? (
        <p className="text-xs text-[var(--fg-muted)]">
          {t.failed > 0 ? tr(t.failed === 1 ? 'money.bd.failed.one' : 'money.bd.failed.many', { count: t.failed, amount: money(Math.max(0, t.failedLoss)) }) : ''}
          {t.open > 0 ? tr(t.open === 1 ? 'money.bd.open.one' : 'money.bd.open.many', { count: t.open, amount: money(t.openValue) }) : ''}
        </p>
      ) : null}
      </div>
      ) : null}
    </section>
  )
}

const ADJUSTMENT_LABEL: Record<'refund' | 'returned' | 'write-off', string> = {
  get refund() { return at('money.adj.refund') },
  get returned() { return at('money.adj.returned') },
  get 'write-off'() { return at('money.adj.writeOff') },
}

/** What happened after deliveries in the period (each on its own day): refunds, returns, write-offs. */
export function AfterDelivery({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const rows = r.adjustments ?? []
  if (!rows.length) return null
  return (
    <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-3 sm:rounded-2xl sm:px-5">
      <p className="text-sm font-semibold">{tr('money.adj.title')}</p>
      <p className="text-xs text-[var(--fg-muted)]">{tr('money.adj.desc')}</p>
      <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
        {rows.slice(0, 12).map((a, i) => (
          <li key={`${a.type}-${a.orderId ?? ''}-${i}`} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate">
                {ADJUSTMENT_LABEL[a.type]}
                {a.orderNumber ? (
                  <>
                    {' · '}
                    {a.orderId ? (
                      <Link to={`/admin/orders/${a.orderId}`} className="text-[var(--brand-text)] hover:underline">
                        #{a.orderNumber}
                      </Link>
                    ) : (
                      `#${a.orderNumber}`
                    )}
                  </>
                ) : null}
              </span>
              <span className="block truncate text-[11px] text-[var(--fg-muted)]">
                {dayLabel(a.day)} · {a.label}
                {a.missingCost ? tr('money.adj.noCost') : ''}
              </span>
            </span>
            <span className={cn('shrink-0 tabular-nums', a.type === 'returned' ? 'text-[var(--success)]' : 'text-[var(--danger)]')}>
              {a.type === 'returned' ? '+' : '−'}
              {money(a.amount)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Finished sales per source: the website, Instagram, the shop… */
export function SalesBySource({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const rows = (r.bySource ?? []).slice().sort((a, b) => b.moneyIn - a.moneyIn)
  if (!rows.length) return null
  const best = Math.max(...rows.map((x) => x.moneyIn), 1)
  return (
    <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-3 sm:rounded-2xl sm:px-5">
      <p className="text-sm font-semibold">{tr('money.src.title')}</p>
      <p className="text-xs text-[var(--fg-muted)]">{tr('money.src.desc')}</p>
      <ul className="mt-3 space-y-2.5">
        {rows.map((s) => (
          <li key={s.origin} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-medium">{tr(`orders.origin.${originOf(s)}` as AdminKey)}</span>
              <span className="shrink-0 tabular-nums">
                {money(s.moneyIn)}
                <span className={cn('ms-2 text-xs', s.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>{signed(s.profit)}</span>
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
              <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.max(2, (s.moneyIn / best) * 100)}%` }} />
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
              {tr(s.sales === 1 ? 'money.src.sales.one' : 'money.src.sales.many', { count: s.sales })}
              {s.open ? tr('money.src.open', { count: s.open }) : ''}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
