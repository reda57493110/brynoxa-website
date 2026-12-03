import { useState } from 'react'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { formatCurrency, formatDate } from '@/lib/format'
import { orderStatusLabel } from '@/lib/orderStatus'
import { useAdminT } from '@/store/adminLangStore'

type Snap = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  if (!value) return null
  return (
    <div className="flex min-w-0 justify-between gap-3">
      <dt className="shrink-0 text-[var(--fg-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-end font-medium" dir={ltr ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  )
}

/**
 * Team history → a delete: "See what was deleted" opens the copy kept at that moment — the order
 * (customer, phone, city, products, prices, total, status, what happened to the stock), the
 * customer account, or the product. Kept with the history line (one year).
 */
export function DeletedSnapshot({ snapshot }: { snapshot: Snap }) {
  const tr = useAdminT()
  const [open, setOpen] = useState(false)
  const type = str(snapshot.type)
  return (
    <div className="mt-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline"
      >
        <SiteIcon name={open ? 'chevron-down' : 'chevron-right'} size={13} className={open ? '' : 'rtl:rotate-180'} />
        {tr(open ? 'hist.hideDeleted' : 'hist.seeDeleted')}
      </button>
      {open ? (
        <div className="mt-1.5 space-y-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-muted)]/30 p-3 text-xs">
          {type === 'order' ? <OrderSnap s={snapshot} /> : type === 'customer' ? <CustomerSnap s={snapshot} /> : type === 'product' ? <ProductSnap s={snapshot} /> : null}
        </div>
      ) : null}
    </div>
  )
}

function OrderSnap({ s }: { s: Snap }) {
  const tr = useAdminT()
  const c = (s.customer as Snap) || {}
  const items = (Array.isArray(s.items) ? s.items : []) as Snap[]
  const p = (s.pricing as Snap) || {}
  const stock = (Array.isArray(s.stock) ? s.stock : []) as string[]
  const dep = s.deposit as Snap | undefined
  return (
    <>
      <dl className="space-y-1">
        <Row label={tr('hist.snap.order')} value={`#${str(s.orderNumber)}`} ltr />
        <Row label={tr('hist.snap.status')} value={s.status ? orderStatusLabel(str(s.status)) : ''} />
        <Row label={tr('hist.snap.placed')} value={s.createdAt ? formatDate(str(s.createdAt)) : ''} />
        <Row label={tr('hist.snap.customer')} value={str(c.name)} />
        <Row label={tr('hist.snap.phone')} value={str(c.phone)} ltr />
        <Row label={tr('hist.snap.city')} value={[str(c.city), str(c.address)].filter(Boolean).join(' — ')} />
      </dl>
      {items.length ? (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
          {items.map((it, i) => (
            <li key={i} className="flex min-w-0 justify-between gap-3 px-2.5 py-1.5">
              <span className="min-w-0 break-words">
                {str(it.name)} <span className="text-[var(--fg-muted)]">× {num(it.qty)}</span>
              </span>
              <span className="shrink-0 tabular-nums">{formatCurrency(num(it.price) * num(it.qty))}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <dl className="space-y-1">
        {num(p.discount) > 0 ? <Row label={tr('hist.snap.discount')} value={`−${formatCurrency(num(p.discount))}${s.coupon ? ` (${str(s.coupon)})` : ''}`} /> : null}
        <Row label={tr('hist.snap.shipping')} value={formatCurrency(num(p.shipping))} />
        <Row label={tr('hist.snap.total')} value={formatCurrency(num(p.total))} />
        {dep ? <Row label={tr('hist.snap.deposit')} value={`${formatCurrency(num(dep.amount))} · ${str(dep.status)}`} /> : null}
      </dl>
      {stock.length ? (
        <div>
          <p className="font-semibold">{tr('hist.snap.stock')}</p>
          <ul className="mt-0.5 list-inside list-disc text-[var(--fg-muted)]">
            {stock.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

function CustomerSnap({ s }: { s: Snap }) {
  const tr = useAdminT()
  return (
    <dl className="space-y-1">
      <Row label={tr('hist.snap.customer')} value={str(s.name)} />
      <Row label={tr('hist.snap.company')} value={str(s.company)} />
      <Row label={tr('hist.snap.phone')} value={str(s.phone)} ltr />
      <Row label={tr('hist.snap.email')} value={str(s.email)} ltr />
      <Row label={tr('hist.snap.since')} value={s.registeredAt ? formatDate(str(s.registeredAt)) : ''} />
      <Row label={tr('hist.snap.orders')} value={String(num(s.orders))} />
    </dl>
  )
}

function ProductSnap({ s }: { s: Snap }) {
  const tr = useAdminT()
  return (
    <dl className="space-y-1">
      <Row label={tr('hist.snap.product')} value={str(s.name)} />
      <Row label="SKU" value={str(s.sku)} ltr />
      <Row label={tr('hist.snap.price')} value={formatCurrency(num(s.price))} />
      <Row label={tr('hist.snap.inStock')} value={String(num(s.stock))} />
    </dl>
  )
}
