import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Kpi, kpiGridClass } from '@/components/admin/analytics/Kit'
import { ProductCostSheet } from '@/components/admin/ProductCostSheet'
import { AfterDelivery, Breakdown, SalesBySource } from '@/components/admin/profit/ProfitSummaryPanels'
import { OrdersTab } from '@/components/admin/profit/ProfitOrdersTab'
import { ProductsTab } from '@/components/admin/profit/ProfitProductsTab'
import { ExpensesTab } from '@/components/admin/profit/ProfitExpensesTab'
import { CourierTab } from '@/components/admin/profit/ProfitCourierTab'
import { signed } from '@/components/admin/profit/profitFormat'
import { formatCurrencyRounded } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { SalesRange } from '@/types'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const RANGES: { value: SalesRange; label: string }[] = [
  { value: 7, get label() { return at('money.r7') } },
  { value: 30, get label() { return at('money.r30') } },
  { value: 90, get label() { return at('money.r90') } },
  { value: 180, get label() { return at('money.r180') } },
  { value: 365, get label() { return at('money.r365') } },
]

const TABS = [
  { id: 'costs', get label() { return at('money.tab.costs') } },
  { id: 'orders', get label() { return at('money.tab.orders') } },
  { id: 'products', get label() { return at('money.tab.products') } },
  { id: 'expenses', get label() { return at('money.tab.expenses') } },
  { id: 'courier', get label() { return at('money.tab.courier') } },
] as const
type Tab = (typeof TABS)[number]['id']

function Loading() {
  return (
    <div className="space-y-4">
      <div className={kpiGridClass}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[6.5rem] rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  )
}

/**
 * Admin → Profit: what the shop really earned — money received minus product cost, courier,
 * transfer fees, per-order costs and expenses. Owner / admin only ("reports" permission).
 */
export function Profit() {
  const tr = useAdminT()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'costs') as Tab
  const [range, setRange] = useState<SalesRange>(30)

  const report = useQuery({
    queryKey: ['admin-profit', range],
    queryFn: async () => (await adminApi.profit.report(range)).data.data,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
  const r = report.data
  const t = r?.totals
  const costs = t ? t.productCost + t.delivery + t.fees + t.other + t.expenses : 0

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader
        title={tr('money.title')}
        description={tr('money.desc')}
        actions={
          <>
            <div role="radiogroup" aria-label={tr('money.period')} className="inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5">
              {RANGES.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={range === o.value}
                  onClick={() => setRange(o.value)}
                  className={cn(
                    'h-8 rounded-full px-3 text-sm font-medium transition',
                    range === o.value ? 'bg-[var(--brand)] text-[var(--brand-fg)]' : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <a href={`/admin-print/profit?days=${range}`} target="_blank" rel="noopener">
              <Button type="button" size="sm" variant="outline">
                {tr('money.download')}
              </Button>
            </a>
          </>
        }
      />

      {report.isError && !r ? (
        <QueryErrorState onRetry={() => report.refetch()} />
      ) : !r || !t ? (
        <Loading />
      ) : (
        <div className={cn('space-y-4 sm:space-y-6', report.isFetching && 'opacity-60 transition-opacity')}>
          <div className={kpiGridClass}>
            <Kpi
              label={tr('money.bd.net')}
              value={<span className={t.netProfit < 0 ? 'text-[var(--danger)]' : undefined}>{signed(Math.round(t.netProfit))}</span>}
              hint={<span className="text-[var(--fg-muted)]">{t.margin !== null ? tr('money.kpi.pctReceived', { pct: t.margin }) : tr('money.kpi.noSales')}</span>}
              icon="banknote"
            />
            <Kpi
              label={tr('money.bd.received')}
              value={formatCurrencyRounded(t.moneyIn)}
              hint={<span className="text-[var(--fg-muted)]">{tr(t.sales === 1 ? 'money.bd.sales.one' : 'money.bd.sales.many', { count: t.sales })}</span>}
              icon="package-check"
            />
            <Kpi
              label={tr('money.kpi.allCosts')}
              value={formatCurrencyRounded(costs)}
              hint={<span className="text-[var(--fg-muted)]">{tr('money.kpi.productsAmt', { amount: formatCurrencyRounded(t.productCost) })}</span>}
              icon="tag"
            />
            <Kpi
              label={tr('money.kpi.deliveryExp')}
              value={formatCurrencyRounded(t.delivery + t.fees + t.other + t.expenses)}
              hint={<span className="text-[var(--fg-muted)]">{tr('money.kpi.courierAmt', { amount: formatCurrencyRounded(t.delivery) })}</span>}
              icon="truck"
            />
          </div>

          {t.salesMissingCost > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2.5 text-sm">
              <SiteIcon name="alert" size={16} className="mt-0.5 shrink-0 text-[var(--warning)]" />
              <p className="min-w-0">
                <span className="font-medium">
                  {tr(t.salesMissingCost === 1 ? 'money.warn.one' : 'money.warn.many', { count: t.salesMissingCost })}
                </span>
                {tr('money.warn.rest')}{' '}
                <button type="button" className="font-medium text-[var(--brand-text)] hover:underline" onClick={() => setParams({})}>
                  {tr('money.warn.set')}
                </button>
              </p>
            </div>
          ) : null}

          <Breakdown r={r} />
          <AfterDelivery r={r} />
          <SalesBySource r={r} />

          <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
            {TABS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setParams(x.id === 'costs' ? {} : { tab: x.id }, { replace: true })}
                className={cn(
                  '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition',
                  tab === x.id ? 'border-[var(--brand)] text-[var(--fg)]' : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]'
                )}
              >
                {x.label}
                {x.id === 'costs' && r.productsWithoutCost.length ? (
                  <span className="ms-1.5 rounded-full bg-[color-mix(in_srgb,var(--warning)_18%,transparent)] px-1.5 text-[10px] text-[var(--warning)]">
                    {r.productsWithoutCost.length}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          {tab === 'costs' ? <ProductCostSheet /> : null}
          {tab === 'orders' ? <OrdersTab r={r} /> : null}
          {tab === 'products' ? <ProductsTab r={r} /> : null}
          {tab === 'expenses' ? <ExpensesTab r={r} /> : null}
          {tab === 'courier' ? <CourierTab r={r} /> : null}
        </div>
      )}
    </div>
  )
}
