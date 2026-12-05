/** Admin → Orders list (pages/admin/Orders.tsx): one order on a phone, with call / WhatsApp / next-step buttons. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Spinner } from '@/components/ui/Spinner'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { OrderItemThumb } from '@/components/admin/OrderThumbs'
import { formatCurrency } from '@/lib/format'
import type { Order, OrderStatus } from '@/types'
import { cn } from '@/lib/cn'
import { customerWhatsAppHref, telHref } from '@/lib/customerContact'
import { timeAgo } from '@/api/teamActivityApi'
import { useAdminT } from '@/store/adminLangStore'
import { at } from '@/i18n/admin'
import { customerName } from './orderListConfig'
import { OriginBadge, PaymentBadge, StatusBadge } from './OrderBadges'

/** The usual next step of an order, for the quick button on phones (null when it needs details). */
function quickNext(o: Order): { status: OrderStatus; label: string } | null {
  const depositDue = o.deposit?.status === 'pending' && (o.deposit.amount || 0) > 0
  if ((o.orderStatus === 'pending' || o.orderStatus === 'no_answer') && !depositDue) return { status: 'confirmed', label: at('move.confirmed') }
  if (o.orderStatus === 'confirmed') return { status: 'shipped', label: at('move.shipped') }
  if (['shipped', 'rescheduled', 'delivery_failed'].includes(o.orderStatus)) return { status: 'delivered', label: at('move.delivered') }
  return null
}

const phoneAction =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--fg)] active:bg-[var(--bg-muted)]'

/** One order on a phone: who, where, how much, and the buttons to deal with it. */
export function PhoneOrderCard({
  o,
  selected,
  onToggle,
  onNext,
  busy,
}: {
  o: Order
  selected: boolean
  onToggle: () => void
  onNext: (status: OrderStatus) => void
  busy: boolean
}) {
  const tr = useAdminT()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = window.setTimeout(() => setArmed(false), 4000)
    return () => window.clearTimeout(t)
  }, [armed])
  const next = quickNext(o)
  const phone = o.shippingAddress?.phone
  const tel = telHref(phone)
  const wa = customerWhatsAppHref(phone, customerName(o), o.orderNumber)
  return (
    <li className={cn('min-w-0 px-3 py-3', selected && 'bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]')}>
      <div className="flex min-w-0 items-start gap-2.5">
        <input
          type="checkbox"
          className="mt-3.5 h-4 w-4 shrink-0 accent-[var(--brand)]"
          checked={selected}
          onChange={onToggle}
          aria-label={tr('orders.selectOrder', { number: o.orderNumber })}
        />
        <Link to={`/admin/orders/${o._id}`} className="flex min-w-0 flex-1 items-start gap-2.5">
          {o.items?.[0] ? <OrderItemThumb item={o.items[0]} size="sm" className="h-11 w-11 shrink-0" /> : null}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="truncate text-[15px] font-semibold">{customerName(o)}</span>
              <span className="shrink-0 text-[15px] font-semibold tabular-nums">{formatCurrency(o.pricing.total)}</span>
            </div>
            <p className="truncate text-xs text-[var(--fg-muted)]">
              {[o.shippingAddress?.city, timeAgo(o.createdAt), `#${o.orderNumber.split('-').pop()}`].filter(Boolean).join(' · ')}
              {o.items?.length > 1 ? ` · ${tr('orders.items', { count: o.items.reduce((a, i) => a + i.qty, 0) })}` : ''}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <StatusBadge o={o} />
              <PaymentBadge o={o} />
              <OriginBadge o={o} />
            </div>
          </div>
        </Link>
      </div>
      <div className="mt-2.5 flex gap-2 ps-[1.6rem]">
        {tel ? (
          <a href={tel} className={phoneAction} aria-label={tr('orders.callAria', { name: customerName(o) })}>
            <SiteIcon name="phone" size={14} /> {tr('orders.call')}
          </a>
        ) : null}
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={phoneAction} aria-label={tr('orders.whatsappAria', { name: customerName(o) })}>
            <SiteIcon name="chat" size={14} /> WhatsApp
          </a>
        ) : null}
        {next ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!armed) return setArmed(true)
              setArmed(false)
              onNext(next.status)
            }}
            className={cn(
              'inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-60',
              armed ? 'bg-[var(--warning)] text-black' : 'bg-[var(--brand)] text-[var(--brand-fg)]'
            )}
          >
            {busy ? <Spinner size="sm" /> : <SiteIcon name="check" size={14} />}
            <span className="truncate">{armed ? tr('orders.tapAgain') : next.label}</span>
          </button>
        ) : (
          <Link to={`/admin/orders/${o._id}`} className={cn(phoneAction, 'flex-1')}>
            {tr('orders.open')}
          </Link>
        )}
      </div>
    </li>
  )
}
