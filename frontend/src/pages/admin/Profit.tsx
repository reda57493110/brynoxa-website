import { useEffect, useState, type ReactNode } from 'react'
import { originOf } from '@/lib/orderOrigin'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { SafeImage } from '@/components/ui/SafeImage'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { Kpi, kpiGridClass } from '@/components/admin/analytics/Kit'
import { ProductCostSheet } from '@/components/admin/ProductCostSheet'
import { dayLabel } from '@/lib/salesBuckets'
import { formatCurrency, formatCurrencyRounded } from '@/lib/format'
import { optimizedImageUrl } from '@/lib/image'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { ExpenseCategory, ProfitOrderKind, ProfitOrderRow, ProfitReport, SalesRange } from '@/types'
import { moroccoDay } from '@/lib/moroccoDay'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'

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

const KIND_LABEL: Record<ProfitOrderKind, string> = {
  get sale() { return at('money.kind.sale') },
  get failed() { return at('money.kind.failed') },
  get open() { return at('money.kind.open') },
  get cancelled() { return at('money.kind.cancelled') },
}
const KIND_TONE: Record<ProfitOrderKind, string> = {
  sale: 'bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]',
  failed: 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]',
  open: 'bg-[var(--bg-muted)] text-[var(--fg-muted)]',
  cancelled: 'bg-[var(--bg-muted)] text-[var(--fg-muted)]',
}

const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  get ads() { return at('money.exp.ads') },
  get packaging() { return at('money.exp.packaging') },
  get delivery() { return at('money.exp.delivery') },
  get rent() { return at('money.exp.rent') },
  get salaries() { return at('money.exp.salaries') },
  get tools() { return at('money.exp.tools') },
  get other() { return at('money.exp.other') },
}

const money = (n: number) => formatCurrency(n)
const signed = (n: number) => (n < 0 ? `−${formatCurrency(Math.abs(n))}` : formatCurrency(n))
const todayKey = () => moroccoDay()

/** Parses a DH amount typed by staff; '' → null. */
function parseAmount(v: string): number | null | undefined {
  const s = v.trim().replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Where the money went: money in, each cost, what is left. */
function Breakdown({ r }: { r: ProfitReport }) {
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
function AfterDelivery({ r }: { r: ProfitReport }) {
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
function SalesBySource({ r }: { r: ProfitReport }) {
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

function OrderCostsEditor({ row, onDone }: { row: ProfitOrderRow; onDone: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [delivery, setDelivery] = useState(row.deliveryIsDefault ? '' : String(row.delivery))
  const [other, setOther] = useState(row.other ? String(row.other) : '')
  const [note, setNote] = useState(row.note)
  const d = parseAmount(delivery)
  const o = parseAmount(other)
  const save = useMutation({
    mutationFn: () => adminApi.profit.setOrderCosts(row.id, { delivery: d ?? null, other: o ?? null, note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      toast.success(tr('money.ed.saved'))
      onDone()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
      <Input
        label={tr('money.ed.delivery')}
        inputMode="decimal"
        placeholder={tr(row.kind === 'failed' ? 'money.ed.defaultReturned' : 'money.ed.defaultDelivered')}
        value={delivery}
        onChange={(e) => setDelivery(e.target.value)}
        error={d === undefined ? tr('money.ed.min0') : undefined}
      />
      <Input
        label={tr('money.ed.other')}
        inputMode="decimal"
        placeholder="0"
        value={other}
        onChange={(e) => setOther(e.target.value)}
        error={o === undefined ? tr('money.ed.min0') : undefined}
      />
      <Input label={tr('money.ed.note')} placeholder={tr('money.ed.notePh')} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" className="h-11" loading={save.isPending} disabled={d === undefined || o === undefined} onClick={() => save.mutate()}>
          {tr('money.save')}
        </Button>
        <Button size="sm" variant="ghost" className="h-11" onClick={onDone}>
          {tr('money.close')}
        </Button>
      </div>
      <p className="text-[11px] text-[var(--fg-muted)] sm:col-span-4">{tr('money.ed.hint')}</p>
    </div>
  )
}

function OrdersTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const [kind, setKind] = useState<ProfitOrderKind | 'all'>('all')
  const [editing, setEditing] = useState<string | null>(null)
  const counts = r.orders.reduce<Record<string, number>>((a, o) => ({ ...a, [o.kind]: (a[o.kind] ?? 0) + 1 }), {})
  const rows = kind === 'all' ? r.orders : r.orders.filter((o) => o.kind === kind)
  const filters = (['all', 'sale', 'failed', 'open', 'cancelled'] as const).filter((k) => k === 'all' || counts[k])

  return (
    <Panel
      title={tr('money.ord.title')}
      description={tr('money.ord.desc')}
      actions={
        <div className="flex flex-wrap gap-1">
          {filters.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                'h-8 rounded-full border px-3 text-xs font-medium',
                kind === k ? 'border-transparent bg-[var(--brand)] text-[var(--brand-fg)]' : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {k === 'all' ? tr('money.all') : KIND_LABEL[k]} {k === 'all' ? r.orders.length : counts[k]}
            </button>
          ))}
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.noOrders')}</p>
      ) : (
        <>
        {/* Phones: one card per order */}
        <ul className="-mx-3 divide-y divide-[var(--border)] sm:hidden">
          {rows.map((o) => (
            <OrderCard key={o.id} o={o} editing={editing === o.id} onEdit={() => setEditing(editing === o.id ? null : o.id)} onDone={() => setEditing(null)} />
          ))}
        </ul>
        <div className="-mx-3 hidden overflow-x-auto sm:-mx-5 sm:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-start text-xs text-[var(--fg-muted)]">
                <th className="px-3 py-2 font-medium sm:ps-5">{tr('money.col.order')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.moneyIn')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.products')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.delivery')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.fees')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.other')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.profit')}</th>
                <th className="px-3 py-2 sm:pe-5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <OrderRow key={o.id} o={o} editing={editing === o.id} onEdit={() => setEditing(editing === o.id ? null : o.id)} onDone={() => setEditing(null)} />
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </Panel>
  )
}

/** Phones: the same order as OrderRow, as a card (no sideways scrolling). */
function OrderCard({ o, editing, onEdit, onDone }: { o: ProfitOrderRow; editing: boolean; onEdit: () => void; onDone: () => void }) {
  const tr = useAdminT()
  const counted = o.kind !== 'open'
  const costs: [string, number, boolean?][] = [
    [tr('money.col.products'), o.productCost, o.missingCost],
    [tr('money.col.delivery'), o.delivery],
    [tr('money.col.fees'), o.fees],
    [tr('money.col.other'), o.other],
  ]
  return (
    <li className="px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/admin/orders/${o.id}`} className="font-medium text-[var(--brand-text)] hover:underline">
            {o.orderNumber}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
            <span className={cn('rounded-full px-1.5 py-px font-medium', KIND_TONE[o.kind])}>{KIND_LABEL[o.kind]}</span>
            <span>{dayLabel(o.day)}</span>
            {o.customer ? <span className="max-w-[9rem] truncate">· {o.customer}</span> : null}
          </div>
        </div>
        <div className="shrink-0 text-end">
          <p className={cn('font-semibold tabular-nums', counted && (o.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'))}>
            {counted ? signed(o.profit) : <span className="text-xs font-normal text-[var(--fg-muted)]">{tr('money.whenDelivered')}</span>}
          </p>
          <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">{tr('money.inAmount', { amount: money(counted ? o.moneyIn : o.total) })}</p>
        </div>
      </div>
      {o.note ? <p className="mt-1 text-[11px] text-[var(--fg-muted)]">“{o.note}”</p> : null}
      <div className="mt-2 flex items-end justify-between gap-2">
        <dl className="grid grid-cols-4 gap-1.5 text-[11px]">
          {costs.map(([label, n, missing]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[var(--fg-muted)]">{label}</dt>
              <dd className={cn('tabular-nums', missing ? 'text-[var(--warning)]' : n ? 'text-[var(--danger)]' : 'text-[var(--fg-muted)]')}>
                {missing ? tr('money.noCost') : n ? `−${money(n)}` : '—'}
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={onEdit} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-xs hover:border-[var(--brand)]">
          <SiteIcon name="pencil" size={12} />
          {tr('money.costs')}
        </button>
      </div>
      {editing ? (
        <div className="mt-3 rounded-xl bg-[var(--bg-muted)]/40 p-3">
          <OrderCostsEditor row={o} onDone={onDone} />
        </div>
      ) : null}
    </li>
  )
}

function OrderRow({ o, editing, onEdit, onDone }: { o: ProfitOrderRow; editing: boolean; onEdit: () => void; onDone: () => void }) {
  const tr = useAdminT()
  const counted = o.kind !== 'open'
  const dim = (n: number) => (n ? <span className="text-[var(--danger)]">−{money(n)}</span> : <span className="text-[var(--fg-muted)]">—</span>)
  return (
    <>
      <tr className="border-b border-[var(--border)] align-top last:border-0">
        <td className="px-3 py-2 sm:ps-5">
          <Link to={`/admin/orders/${o.id}`} className="font-medium text-[var(--brand-text)] hover:underline">
            {o.orderNumber}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
            <span className={cn('rounded-full px-1.5 py-px font-medium', KIND_TONE[o.kind])}>{KIND_LABEL[o.kind]}</span>
            <span>{dayLabel(o.day)}</span>
            {o.customer ? <span className="max-w-[10rem] truncate">· {o.customer}</span> : null}
          </div>
          {o.note ? <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">“{o.note}”</p> : null}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{counted ? money(o.moneyIn) : <span className="text-[var(--fg-muted)]">{money(o.total)}</span>}</td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
          {o.missingCost ? (
            <span className="text-[var(--warning)]" title={tr('money.noCostTitle')}>
              {o.productCost ? `−${money(o.productCost)} ` : ''}{tr('money.noCost')}
            </span>
          ) : (
            dim(o.productCost)
          )}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
          {dim(o.delivery)}
          {o.delivery && o.deliveryIsDefault ? <span className="block text-[10px] text-[var(--fg-muted)]">{tr('money.default')}</span> : null}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{dim(o.fees)}</td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{dim(o.other)}</td>
        <td className={cn('px-2 py-2 whitespace-nowrap text-right font-semibold tabular-nums', counted && (o.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'))}>
          {counted ? signed(o.profit) : <span className="text-xs font-normal text-[var(--fg-muted)]">{tr('money.whenDelivered')}</span>}
        </td>
        <td className="px-3 py-2 text-right sm:pe-5">
          <button type="button" onClick={onEdit} className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-xs hover:border-[var(--brand)]">
            <SiteIcon name="pencil" size={12} />
            {tr('money.costs')}
          </button>
        </td>
      </tr>
      {editing ? (
        <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]/40">
          <td colSpan={8} className="px-3 py-3 sm:px-5">
            <OrderCostsEditor row={o} onDone={onDone} />
          </td>
        </tr>
      ) : null}
    </>
  )
}

/** Inline "set cost price" for a product; also fills past orders that had no cost. */
function CostInput({ productId, initial }: { productId: string; initial?: number | null }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [value, setValue] = useState(initial != null ? String(initial) : '')
  const parsed = parseAmount(value)
  const save = useMutation({
    mutationFn: (cost: number) => adminApi.profit.setProductCost(productId, { costPrice: cost }, true),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      const n = res.data.data.ordersUpdated
      toast.success(n ? tr(n === 1 ? 'money.cost.savedOne' : 'money.cost.savedMany', { count: n }) : tr('money.cost.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <form
      className="flex items-center justify-end gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (typeof parsed === 'number') save.mutate(parsed)
      }}
    >
      <input
        inputMode="decimal"
        aria-label={tr('money.cost.aria')}
        placeholder={tr('money.cost.ph')}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 w-24 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-right text-sm tabular-nums outline-none focus:border-[var(--brand)]"
      />
      <Button type="submit" size="sm" variant="outline" className="h-8" loading={save.isPending} disabled={typeof parsed !== 'number'}>
        {tr('money.save')}
      </Button>
    </form>
  )
}

function ProductThumb({ image, name }: { image?: string; name: string }) {
  return (
    <span className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-muted)]">
      {image ? <SafeImage src={optimizedImageUrl(image, 96)} alt={name} className="size-full object-cover" /> : null}
    </span>
  )
}

function ProductsTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  return (
    <div className="space-y-4">
      <Panel title={tr('money.prod.title')} description={tr('money.prod.desc')}>
        {r.products.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.noDelivered')}</p>
        ) : (
          <>
          {/* Phones: one line per product */}
          <ul className="-mx-3 divide-y divide-[var(--border)] sm:hidden">
            {r.products.map((p) => (
              <li key={p.productId} className="px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ProductThumb image={p.image} name={p.name} />
                  <div className="min-w-0 flex-1">
                    {p.exists ? (
                      <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-1 text-sm font-medium hover:text-[var(--brand-text)]">
                        {p.name}
                      </Link>
                    ) : (
                      <span className="line-clamp-1 text-sm font-medium">{p.name}</span>
                    )}
                    <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                      {tr('money.soldLine', { count: p.units, amount: money(p.revenue) })}
                      {!p.missingCost ? <span className="text-[var(--danger)]"> · −{money(p.cost)}</span> : null}
                    </p>
                  </div>
                  {!p.missingCost ? (
                    <div className="shrink-0 text-end">
                      <p className={cn('text-sm font-semibold tabular-nums', p.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>{signed(p.profit)}</p>
                      {p.margin !== null ? <p className="text-[10px] text-[var(--fg-muted)]">{tr('money.marginPct', { pct: p.margin })}</p> : null}
                    </div>
                  ) : null}
                </div>
                {p.missingCost ? (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--warning)]">{tr('money.noCostPrice')}</span>
                    {p.exists ? <CostInput productId={p.productId} initial={p.costPrice} /> : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="-mx-3 hidden overflow-x-auto sm:-mx-5 sm:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-start text-xs text-[var(--fg-muted)]">
                  <th className="px-3 py-2 font-medium sm:ps-5">{tr('money.col.product')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.sold')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.sales')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.cost')}</th>
                  <th className="px-3 py-2 text-right font-medium sm:pe-5">{tr('money.col.profit')}</th>
                </tr>
              </thead>
              <tbody>
                {r.products.map((p) => (
                  <tr key={p.productId} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 sm:ps-5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProductThumb image={p.image} name={p.name} />
                        {p.exists ? (
                          <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-2 min-w-0 font-medium hover:text-[var(--brand-text)]">
                            {p.name}
                          </Link>
                        ) : (
                          <span className="line-clamp-2 min-w-0 font-medium">{p.name}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{p.units}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{money(p.revenue)}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
                      {p.missingCost ? (
                        p.exists ? (
                          <CostInput productId={p.productId} initial={p.costPrice} />
                        ) : (
                          <span className="text-[var(--warning)]">{tr('money.noCost')}</span>
                        )
                      ) : (
                        <span className="text-[var(--danger)]">−{money(p.cost)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums sm:pe-5">
                      {p.missingCost ? (
                        <span className="text-xs text-[var(--fg-muted)]">{tr('money.setCost')}</span>
                      ) : (
                        <>
                          <span className={cn('font-semibold', p.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>{signed(p.profit)}</span>
                          {p.margin !== null ? <span className="block text-[10px] text-[var(--fg-muted)]">{tr('money.marginPct', { pct: p.margin })}</span> : null}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>

      {r.productsWithoutCost.length > 0 ? (
        <Panel
          title={tr('money.without.title', { count: `${r.productsWithoutCost.length}${r.productsWithoutCost.length === 50 ? '+' : ''}` })}
          description={tr('money.without.desc')}
        >
          <ul className="divide-y divide-[var(--border)]">
            {r.productsWithoutCost.map((p) => (
              <li key={p.productId} className="flex items-center gap-2.5 py-2">
                <ProductThumb image={p.image} name={p.name} />
                <div className="min-w-0 flex-1">
                  <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-1 text-sm font-medium hover:text-[var(--brand-text)]">
                    {p.name}
                  </Link>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {tr('money.sellsFor', { amount: money(p.price) })}
                    {p.sku ? ` · ${p.sku}` : ''}
                  </p>
                </div>
                <CostInput productId={p.productId} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  )
}

function ExpensesTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('ads')
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(todayKey)
  const parsed = parseAmount(amount)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-profit'] })
    qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
  }
  const add = useMutation({
    mutationFn: () => adminApi.profit.addExpense({ label: label.trim(), category, amount: parsed as number, day }),
    onSuccess: () => {
      refresh()
      setLabel('')
      setAmount('')
      toast.success(tr('money.exp.added'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: string) => adminApi.profit.deleteExpense(id),
    onSuccess: () => {
      refresh()
      toast.success(tr('money.exp.deleted'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const canAdd = label.trim() && typeof parsed === 'number' && parsed > 0 && day

  return (
    <div className="space-y-4">
      <Panel title={tr('money.exp.addTitle')} description={tr('money.exp.addDesc')}>
        <form
          className="grid gap-2 sm:grid-cols-[2fr_1.3fr_1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            if (canAdd) add.mutate()
          }}
        >
          <Input label={tr('money.exp.what')} placeholder={tr('money.exp.whatPh')} maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
          <Select
            label={tr('money.exp.type')}
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            options={(Object.keys(EXPENSE_LABEL) as ExpenseCategory[]).map((c) => ({ value: c, label: EXPENSE_LABEL[c] }))}
          />
          <Input label={tr('money.amountDh')} inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Input label={tr('money.exp.date')} type="date" value={day} max={todayKey()} onChange={(e) => setDay(e.target.value)} />
          <Button type="submit" className="h-11" loading={add.isPending} disabled={!canAdd}>
            {tr('money.exp.add')}
          </Button>
        </form>
      </Panel>

      <Panel title={tr('money.exp.listTitle', { amount: formatCurrency(r.totals.expenses) })} description={`${dayLabel(r.from)} – ${dayLabel(r.to)}`}>
        {r.expenses.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.exp.none')}</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {r.expenses.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.label}</p>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {EXPENSE_LABEL[e.category]} · {dayLabel(e.day)}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums text-[var(--danger)]">−{money(e.amount)}</span>
                <button
                  type="button"
                  aria-label={tr('money.exp.deleteAria', { label: e.label })}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(tr('money.exp.confirm', { label: e.label }))) remove.mutate(e.id)
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--danger)]"
                >
                  <SiteIcon name="trash" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

function CourierTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [delivered, setDelivered] = useState(String(r.courierCosts.delivered || ''))
  const [returned, setReturned] = useState(String(r.courierCosts.returned || ''))
  useEffect(() => {
    setDelivered(String(r.courierCosts.delivered || ''))
    setReturned(String(r.courierCosts.returned || ''))
  }, [r.courierCosts.delivered, r.courierCosts.returned])
  const d = parseAmount(delivered)
  const ret = parseAmount(returned)
  const save = useMutation({
    mutationFn: () => adminApi.profit.setCourier({ delivered: d ?? 0, returned: ret ?? 0 }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      toast.success(tr('money.cou.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <Panel
      title={tr('money.cou.title')}
      description={tr('money.cou.desc')}
    >
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <Input
          label={tr('money.cou.delivered')}
          inputMode="decimal"
          placeholder={tr('money.cou.ph', { n: 35 })}
          value={delivered}
          onChange={(e) => setDelivered(e.target.value)}
          error={d === undefined ? tr('money.ed.min0') : undefined}
        />
        <Input
          label={tr('money.cou.returned')}
          inputMode="decimal"
          placeholder={tr('money.cou.ph', { n: 15 })}
          value={returned}
          onChange={(e) => setReturned(e.target.value)}
          error={ret === undefined ? tr('money.ed.min0') : undefined}
        />
      </div>
      <p className="text-xs text-[var(--fg-muted)]">
        {tr('money.cou.hint')}
      </p>
      <Button loading={save.isPending} disabled={d === undefined || ret === undefined} onClick={() => save.mutate()}>
        {tr('money.cou.save')}
      </Button>
    </Panel>
  )
}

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
