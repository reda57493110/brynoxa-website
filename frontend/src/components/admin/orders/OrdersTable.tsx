/** Admin → Orders list (pages/admin/Orders.tsx): the order table on tablets and computers. */
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { OrderItemThumb } from '@/components/admin/OrderThumbs'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format'
import type { Order } from '@/types'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { customerName } from './orderListConfig'
import { OriginBadge, PaymentBadge, StatusBadge } from './OrderBadges'

export function OrdersTable({
  items,
  total,
  selected,
  allOnPage,
  toggleAll,
  toggle,
  printSlips,
  setDeleteId,
}: {
  items: Order[]
  total: number
  selected: Set<string>
  allOnPage: boolean
  toggleAll: () => void
  toggle: (id: string) => void
  printSlips: (ids: string[]) => void
  setDeleteId: (id: string) => void
}) {
  const tr = useAdminT()
  return (
    <div className="hidden min-w-0 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] md:block">
      <table className="w-full min-w-[760px] text-start text-sm">
        <thead className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
          <tr>
            <th className="w-9 py-2 ps-3">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--brand)]"
                checked={allOnPage}
                onChange={toggleAll}
                aria-label={tr('orders.selectAllPage')}
                disabled={!items.length}
              />
            </th>
            <th className="px-2 py-2 font-medium">{tr('common.order')}</th>
            <th className="px-2 py-2 font-medium">{tr('common.customer')}</th>
            <th className="px-2 py-2 font-medium">{tr('common.date')}</th>
            <th className="px-2 py-2 text-end font-medium">{tr('common.total')}</th>
            <th className="px-2 py-2 font-medium">{tr('common.payment')}</th>
            <th className="px-2 py-2 font-medium">{tr('common.status')}</th>
            <th className="whitespace-nowrap py-2 pe-3 text-end font-normal">
              {total === 1 ? tr('orders.countOne') : tr('orders.count', { count: total })}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {items.map((o) => (
            <tr key={o._id} className={cn('hover:bg-[var(--bg-muted)]', selected.has(o._id) && 'bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]')}>
              <td className="py-2 ps-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--brand)]"
                  checked={selected.has(o._id)}
                  onChange={() => toggle(o._id)}
                  aria-label={tr('orders.selectOrder', { number: o.orderNumber })}
                />
              </td>
              <td className="px-2 py-2">
                <Link to={`/admin/orders/${o._id}`} className="flex items-center gap-2 font-medium hover:text-[var(--brand-text)]">
                  {o.items?.[0] ? <OrderItemThumb item={o.items[0]} size="sm" className="h-8 w-8" /> : null}
                  <span className="whitespace-nowrap"><bdi dir="ltr">#{o.orderNumber}</bdi></span>
                </Link>
              </td>
              <td className="max-w-[12rem] px-2 py-2">
                <p className="truncate">{customerName(o)}</p>
                <p className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                  <span className="truncate" dir="ltr">{o.shippingAddress?.phone}</span>
                  <OriginBadge o={o} />
                </p>
              </td>
              <td className="whitespace-nowrap px-2 py-2 text-[var(--fg-muted)]" title={formatDateTime(o.createdAt)}>
                {formatDate(o.createdAt)}
              </td>
              <td className="whitespace-nowrap px-2 py-2 text-end font-medium tabular-nums">{formatCurrency(o.pricing.total)}</td>
              <td className="px-2 py-2">
                <PaymentBadge o={o} />
              </td>
              <td className="px-2 py-2">
                <StatusBadge o={o} />
              </td>
              <td className="py-2 pe-3">
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" aria-label={tr('orders.printSlip')} title={tr('orders.printSlip')} onClick={() => printSlips([o._id])}>
                    <SiteIcon name="package" size={15} />
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={tr('orders.deleteOrder')} title={tr('orders.deleteOrder')} onClick={() => setDeleteId(o._id)}>
                    <SiteIcon name="trash" size={15} />
                  </Button>
                  <Link
                    to={`/admin/orders/${o._id}`}
                    aria-label={tr('orders.openOrder', { number: o.orderNumber })}
                    title={tr('orders.open')}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg)]"
                  >
                    <SiteIcon name="chevron-right" size={15} className="rtl:rotate-180" />
                  </Link>
                </div>
              </td>
            </tr>
          ))}
          {!items.length ? (
            <tr>
              <td colSpan={8} className="px-4 py-6 text-center text-sm text-[var(--fg-muted)]">
                {tr('orders.noOrders')}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}
