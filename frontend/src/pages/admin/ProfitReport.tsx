import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { formatCurrency, dateLocale } from '@/lib/format'
import { dayLabel } from '@/lib/salesBuckets'
import { cn } from '@/lib/cn'
import type { ExpenseCategory, ProfitOrderKind, ProfitReport as Report, SalesRange } from '@/types'
import { brandName } from '@/lib/brand'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const RANGES: { value: SalesRange; label: string }[] = [
  { value: 7, get label() { return at('money.rl7') } },
  { value: 30, get label() { return at('money.rl30') } },
  { value: 90, get label() { return at('money.rl90') } },
  { value: 180, get label() { return at('money.rl180') } },
  { value: 365, get label() { return at('money.rl365') } },
]

const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  get ads() { return at('money.exp.ads') },
  get packaging() { return at('money.exp.packaging') },
  get delivery() { return at('money.exp.delivery') },
  get rent() { return at('money.exp.rent') },
  get salaries() { return at('money.exp.salaries') },
  get tools() { return at('money.exp.tools') },
  get other() { return at('money.exp.other') },
}

const RESULT: Record<ProfitOrderKind, { label: string; cls: string }> = {
  sale: { get label() { return at('money.kind.sale') }, cls: 'bg-emerald-50 text-emerald-700' },
  failed: { get label() { return at('money.kind.failed') }, cls: 'bg-rose-50 text-rose-700' },
  open: { get label() { return at('money.kind.open') }, cls: 'bg-slate-100 text-slate-600' },
  cancelled: { get label() { return at('money.kind.cancelled') }, cls: 'bg-slate-100 text-slate-500' },
}

// Fixed colours: the report is always printed on white paper
const SLICES = [
  { key: 'productCost', get label() { return at('money.bd.productCost') }, color: '#64748b' },
  { key: 'delivery', get label() { return at('money.col.delivery') }, color: '#0ea5e9' },
  { key: 'fees', get label() { return at('money.rep.fees') }, color: '#a855f7' },
  { key: 'other', get label() { return at('money.bd.other') }, color: '#f59e0b' },
  { key: 'expenses', get label() { return at('money.bd.expenses') }, color: '#f43f5e' },
  { key: 'netProfit', get label() { return at('money.bd.net') }, color: '#10b981' },
] as const

const dh = (n: number) => formatCurrency(n)
const signed = (n: number) => (n < 0 ? `−${formatCurrency(-n)}` : formatCurrency(n))
const pctOf = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : '—')

function Title({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-slate-200 pb-1.5">
      <h2 className="text-[13px] font-bold tracking-wide text-slate-900 uppercase">{children}</h2>
      {hint ? <span className="text-[10px] text-slate-500">{hint}</span> : null}
    </div>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2.5">
      <p className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className={cn('mt-0.5 text-lg font-bold tabular-nums', tone === 'good' ? 'text-emerald-600' : tone === 'bad' ? 'text-rose-600' : 'text-slate-900')}>
        {value}
      </p>
      {sub ? <p className="text-[10px] text-slate-500">{sub}</p> : null}
    </div>
  )
}

/** Money received split into where it went (one bar). */
function MoneyBar({ r }: { r: Report }) {
  const tr = useAdminT()
  const t = r.totals
  const parts = SLICES.map((s) => ({ ...s, value: Math.max(0, t[s.key]) }))
  const whole = Math.max(t.moneyIn, parts.reduce((a, p) => a + p.value, 0))
  return (
    <div>
      <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-100">
        {whole > 0
          ? parts.map((p) =>
              p.value > 0 ? <span key={p.key} style={{ width: `${(p.value / whole) * 100}%`, background: p.color }} className="h-full" title={p.label} /> : null
            )
          : null}
      </div>
      <ul className="mt-2.5 grid grid-cols-3 gap-x-4 gap-y-1.5 text-[11px]">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{p.label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{pctOf(p.value, t.moneyIn)}</span>
          </li>
        ))}
      </ul>
      {t.netProfit < 0 ? <p className="mt-1.5 text-[11px] font-medium text-rose-600">{tr('money.rep.loss', { amount: dh(-t.netProfit) })}</p> : null}
    </div>
  )
}

function Statement({ r }: { r: Report }) {
  const tr = useAdminT()
  const t = r.totals
  const line = (label: string, value: number, hint?: string, minus = true) => (
    <tr className="border-b border-slate-100">
      <td className="py-1.5 pe-3">
        <span className="text-[12px] text-slate-800">{label}</span>
        {hint ? <span className="block text-[10px] text-slate-500">{hint}</span> : null}
      </td>
      <td className={cn('py-1.5 text-end text-[12px] tabular-nums', minus && value > 0 ? 'text-rose-600' : 'text-slate-900')}>
        {minus && value > 0 ? `−${dh(value)}` : dh(value)}
      </td>
      <td className="w-14 py-1.5 text-end text-[10px] text-slate-400 tabular-nums">{pctOf(value, t.moneyIn)}</td>
    </tr>
  )
  return (
    <table className="w-full">
      <tbody>
        {line(tr('money.bd.received'), t.moneyIn, `${tr(t.sales === 1 ? 'money.bd.sales.one' : 'money.bd.sales.many', { count: t.sales })}${t.shippingCharged ? tr('money.bd.inclShipping', { amount: dh(t.shippingCharged) }) : ''}`, false)}
        {line(tr('money.bd.productCost'), t.productCost, tr('money.bd.productCostHint'))}
        {line(tr('money.bd.delivery'), t.delivery, tr('money.rep.deliveryHint', { delivered: dh(r.courierCosts.delivered), returned: dh(r.courierCosts.returned) }))}
        {line(tr('money.rep.feesCovered'), t.fees)}
        {line(tr('money.bd.other'), t.other, tr('money.rep.otherHint'))}
        {line(tr('money.bd.expenses'), t.expenses, r.expensesByCategory.map((c) => `${EXPENSE_LABEL[c.category]} ${dh(c.amount)}`).join(' · ') || undefined)}
        <tr>
          <td className="pt-2.5 text-[13px] font-bold text-slate-900">{tr('money.bd.net')}</td>
          <td className={cn('pt-2.5 text-end text-[15px] font-bold tabular-nums', t.netProfit < 0 ? 'text-rose-600' : 'text-emerald-600')}>{signed(t.netProfit)}</td>
          <td className="pt-2.5 text-end text-[10px] text-slate-400 tabular-nums">{t.margin !== null ? `${t.margin}%` : ''}</td>
        </tr>
      </tbody>
    </table>
  )
}

const th = 'py-1.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase'
const td = 'py-1.5 text-[11px] tabular-nums'

function ReportBody({ r }: { r: Report }) {
  const tr = useAdminT()
  const t = r.totals
  const costs = t.productCost + t.delivery + t.fees + t.other + t.expenses
  const products = r.products.slice(0, 15)
  const orders = r.orders

  return (
    <article className="report w-[210mm] bg-white px-[14mm] py-[12mm] text-slate-900 print:px-0 print:py-0">
      {/* Header */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="flex items-center gap-3">
          <img src="/brand/brynoxa-mark.png" alt="" className="size-10 rounded-lg bg-[#080B0E]" />
          <div>
            <p className="text-lg leading-tight font-bold">{brandName()}</p>
            <p className="text-[11px] text-slate-500">{tr('money.rep.title')}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="text-[13px] font-semibold">
            {dayLabel(r.from)} – {dayLabel(r.to)}
          </p>
          <p className="text-[10px] text-slate-500">
            {tr('money.rep.made', { days: r.range, date: new Date().toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}
          </p>
        </div>
      </header>

      {/* Headline */}
      <section className="mt-5 grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-2.5">
        <div className={cn('rounded-xl px-4 py-3 text-white', t.netProfit < 0 ? 'bg-rose-600' : 'bg-emerald-600')}>
          <p className="text-[10px] font-medium tracking-wide uppercase opacity-90">{tr('money.bd.net')}</p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums">{signed(t.netProfit)}</p>
          <p className="text-[10px] opacity-90">{t.margin !== null ? tr('money.kpi.pctReceived', { pct: t.margin }) : tr('money.rep.noSalesPeriod')}</p>
        </div>
        <Stat label={tr('money.bd.received')} value={dh(t.moneyIn)} sub={tr(t.sales === 1 ? 'money.bd.sales.one' : 'money.bd.sales.many', { count: t.sales })} />
        <Stat label={tr('money.kpi.allCosts')} value={dh(costs)} sub={tr('money.kpi.productsAmt', { amount: dh(t.productCost) })} />
        <Stat
          label={tr('money.tab.orders')}
          value={String(t.sales + t.failed + t.open)}
          sub={tr('money.rep.ordersSub', { failed: t.failed, open: t.open })}
          tone={t.failed > 0 && t.failed >= t.sales ? 'bad' : undefined}
        />
      </section>

      {t.salesMissingCost > 0 ? (
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          {tr(t.salesMissingCost === 1 ? 'money.rep.warn.one' : 'money.rep.warn.many', { count: t.salesMissingCost })}
        </p>
      ) : null}

      {/* Where the money went */}
      <section className="mt-6 break-inside-avoid">
        <Title hint={tr('money.rep.share')}>{tr('money.bd.title')}</Title>
        <MoneyBar r={r} />
      </section>

      <section className="mt-6 break-inside-avoid">
        <Title>{tr('money.rep.statement')}</Title>
        <Statement r={r} />
        {t.failed > 0 || t.open > 0 ? (
          <p className="mt-2 text-[10px] text-slate-500">
            {t.failed > 0 ? tr(t.failed === 1 ? 'money.rep.failed.one' : 'money.rep.failed.many', { count: t.failed, amount: dh(Math.max(0, t.failedLoss)) }) : ''}
            {t.open > 0 ? tr(t.open === 1 ? 'money.rep.open.one' : 'money.rep.open.many', { count: t.open, amount: dh(t.openValue) }) : ''}
          </p>
        ) : null}
      </section>

      {/* Products */}
      <section className="mt-6">
        <Title hint={r.products.length > products.length ? tr('money.rep.top', { n: products.length, total: r.products.length }) : undefined}>{tr('money.rep.best')}</Title>
        {products.length ? (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 text-start">
                <th className={cn(th, 'text-start')}>{tr('money.col.product')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.sold')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.sales')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.cost')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.profit')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.margin')}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.productId} className="break-inside-avoid border-b border-slate-100">
                  <td className="max-w-[70mm] py-1.5 pe-2 text-[11px] font-medium">{p.name}</td>
                  <td className={cn(td, 'text-end')}>{p.units}</td>
                  <td className={cn(td, 'text-end')}>{dh(p.revenue)}</td>
                  <td className={cn(td, 'text-end text-slate-500')}>{p.missingCost ? tr('money.noCost') : dh(p.cost)}</td>
                  <td className={cn(td, 'text-end font-semibold', p.missingCost ? 'text-slate-400' : p.profit < 0 ? 'text-rose-600' : 'text-emerald-600')}>
                    {p.missingCost ? '—' : signed(p.profit)}
                  </td>
                  <td className={cn(td, 'text-end text-slate-500')}>{p.missingCost || p.margin === null ? '—' : `${p.margin}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-[11px] text-slate-500">{tr('money.noDelivered')}</p>
        )}
      </section>

      {/* Orders */}
      <section className="mt-6">
        <Title hint={tr(orders.length === 1 ? 'money.rep.orders.one' : 'money.rep.orders.many', { count: orders.length })}>{tr('money.tab.orders')}</Title>
        {orders.length ? (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className={cn(th, 'text-start')}>{tr('money.col.order')}</th>
                <th className={cn(th, 'text-start')}>{tr('money.col.customer')}</th>
                <th className={cn(th, 'text-start')}>{tr('money.col.result')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.received')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.costs')}</th>
                <th className={cn(th, 'text-end')}>{tr('money.col.profit')}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const c = o.productCost + o.delivery + o.fees + o.other
                const open = o.kind === 'open'
                return (
                  <tr key={o.id} className="break-inside-avoid border-b border-slate-100">
                    <td className="py-1.5 pe-2">
                      <span className="block text-[11px] font-medium">{o.orderNumber}</span>
                      <span className="block text-[9px] text-slate-500">{dayLabel(o.day)}</span>
                    </td>
                    <td className="max-w-[40mm] truncate py-1.5 pe-2 text-[11px]">{o.customer || '—'}</td>
                    <td className="py-1.5">
                      <span className={cn('rounded-full px-2 py-0.5 text-[9px] font-semibold', RESULT[o.kind].cls)}>{RESULT[o.kind].label}</span>
                    </td>
                    <td className={cn(td, 'text-end')}>{open ? <span className="text-slate-400">{dh(o.total)}</span> : dh(o.moneyIn)}</td>
                    <td className={cn(td, 'text-end text-slate-500')}>{c ? `−${dh(c)}` : '—'}</td>
                    <td className={cn(td, 'text-end font-semibold', open ? 'font-normal text-slate-400' : o.profit < 0 ? 'text-rose-600' : 'text-emerald-600')}>
                      {open ? tr('money.rep.later') : signed(o.profit)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-[11px] text-slate-500">{tr('money.noOrders')}</p>
        )}
      </section>

      {/* Expenses */}
      {r.expenses.length ? (
        <section className="mt-6 break-inside-avoid">
          <Title hint={dh(t.expenses)}>{tr('money.bd.expenses')}</Title>
          <table className="w-full">
            <tbody>
              {r.expenses.map((e) => (
                <tr key={e.id} className="border-b border-slate-100">
                  <td className="w-20 py-1.5 text-[10px] text-slate-500">{dayLabel(e.day)}</td>
                  <td className="py-1.5 text-[11px]">
                    {e.label}
                    <span className="ms-1.5 text-[10px] text-slate-500">{EXPENSE_LABEL[e.category]}</span>
                  </td>
                  <td className={cn(td, 'text-end text-rose-600')}>−{dh(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <footer className="mt-8 border-t border-slate-200 pt-2 text-[9px] text-slate-400">
        {tr('money.rep.footer')}
      </footer>
    </article>
  )
}

/** A4 width at 96 dpi */
const PAGE_PX = 794

/**
 * Shows the A4 page whole on small screens (like a PDF viewer): the page keeps its print layout
 * and is scaled down to the screen width instead of reflowing with bigger text.
 */
function FitPage({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = () => setScale(Math.min(1, el.clientWidth / PAGE_PX))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="w-full">
      <div className="fit-page mx-auto shadow-sm print:shadow-none" style={{ width: PAGE_PX, zoom: scale }}>
        {children}
      </div>
    </div>
  )
}

/**
 * Printable profit report (A4) for the chosen period — opened from Admin → Profit. "Download PDF"
 * uses the browser's print dialog (Save as PDF).
 */
export function ProfitReport() {
  const tr = useAdminT()
  const [params, setParams] = useSearchParams()
  const raw = Number(params.get('days'))
  const range = (RANGES.some((x) => x.value === raw) ? raw : 30) as SalesRange

  const report = useQuery({
    queryKey: ['admin-profit', range],
    queryFn: async () => (await adminApi.profit.report(range)).data.data,
    staleTime: 30_000,
  })
  const r = report.data

  useEffect(() => {
    const prev = document.title
    if (r) document.title = at('money.rep.docTitle', { brand: brandName(), from: r.from, to: r.to })
    return () => {
      document.title = prev
    }
  }, [r])

  return (
    <div className="min-h-dvh bg-slate-200 p-2 sm:p-4 print:bg-white print:p-0">
      <style>{'@page { size: A4; margin: 12mm 14mm } html { -webkit-text-size-adjust: 100%; text-size-adjust: 100% } @media print { html, body { background: #fff !important } .fit-page { zoom: 1 !important; width: auto !important } .report { width: auto !important } }'}</style>
      <div className="mx-auto mb-2 flex max-w-[210mm] items-center justify-between gap-2 sm:mb-4 print:hidden">
        <select
          aria-label={tr('money.period')}
          value={range}
          onChange={(e) => setParams({ days: e.target.value }, { replace: true })}
          className="h-8 rounded-full border-0 bg-white px-3 text-[13px] font-medium text-slate-900 shadow-sm sm:hidden"
        >
          {RANGES.map((x) => (
            <option key={x.value} value={x.value}>
              {tr('money.rep.last', { label: x.label })}
            </option>
          ))}
        </select>
        <div className="flex gap-0.5 rounded-full bg-white p-0.5 shadow-sm max-sm:hidden">
          {RANGES.map((x) => (
            <button
              key={x.value}
              type="button"
              onClick={() => setParams({ days: String(x.value) }, { replace: true })}
              className={cn('h-7 shrink-0 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap sm:h-8 sm:px-3', range === x.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900')}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[11px] text-slate-600 max-md:hidden">{tr('money.rep.pdfHint')}</span>
          <Button size="sm" className="h-8 px-3 text-[12px] sm:h-9 sm:text-sm" onClick={() => window.print()} disabled={!r}>
            <span className="sm:hidden">PDF</span>
            <span className="max-sm:hidden">{tr('money.rep.downloadPdf')}</span>
          </Button>
        </div>
      </div>

      {report.isError ? (
        <p className="mx-auto max-w-[210mm] rounded-xl bg-white p-6 text-sm text-rose-600">{tr('money.rep.error')}</p>
      ) : !r ? (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      ) : (
        <div className={cn(report.isFetching && 'opacity-60')}>
          <FitPage>
            <ReportBody r={r} />
          </FitPage>
        </div>
      )}
    </div>
  )
}
