/** Admin → Orders list (pages/admin/Orders.tsx): the status, payment and source badges shown on each order. */
import { originOf } from '@/lib/orderOrigin'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { attentionReasons, orderStatusLabel, orderStatusVariant, refundState } from '@/lib/orderStatus'
import type { Order } from '@/types'
import { at, type AdminKey } from '@/i18n/admin'
import { originLabel } from './orderListConfig'

/** One short payment label from the money records (separate from the order status). */
function paymentBadge(o: Order): { label: string; variant: BadgeVariant } {
  const refund = refundState(o)
  if (refund === 'due') return { label: at('orders.pay.refundDue'), variant: 'danger' }
  if (refund === 'refunded') return { label: at('pay.refunded'), variant: 'muted' }
  if (refund === 'partial') return { label: at('orders.pay.partRefunded'), variant: 'warning' }
  if (o.paymentStatus === 'paid') return { label: at('pay.paid'), variant: 'success' }
  if (o.paymentStatus === 'failed') return { label: at('pay.failed'), variant: 'muted' }
  if (o.deposit?.status === 'received') return { label: at('orders.pay.depositPaid'), variant: 'brand' }
  if (o.deposit?.status === 'pending' && o.deposit.amount > 0 && o.deposit.payment) return { label: at('orders.pay.depositSent'), variant: 'brand' }
  if (o.deposit?.status === 'pending' && o.deposit.amount > 0) return { label: at('orders.pay.depositDue'), variant: 'warning' }
  return { label: at('orders.pay.cod'), variant: 'default' }
}

/** attentionReasons() (lib/orderStatus.ts) gives English sentences: shown in the admin language */
const REASON_KEY: Record<string, AdminKey> = {
  'Waiting over 24 h': 'orders.reason.waiting',
  'Call the customer again': 'orders.reason.callAgain',
  'Arrange a new delivery': 'orders.reason.newDelivery',
  'Delivery due': 'orders.reason.deliveryDue',
  'Arrange the return': 'orders.reason.arrangeReturn',
  'Return not received after 7 days': 'orders.reason.returnLate',
  'Refund due': 'orders.pay.refundDue',
}
const reasonLabel = (r: string) => (REASON_KEY[r] ? at(REASON_KEY[r]) : r)

/** Status badge; a small warning icon (reasons on hover) when the order needs action. */
export function StatusBadge({ o }: { o: Order }) {
  const reasons = attentionReasons(o).filter((r) => r !== 'Refund due').map(reasonLabel)
  return (
    <span className="inline-flex items-center gap-1">
      <Badge variant={orderStatusVariant(o.orderStatus)}>{orderStatusLabel(o.orderStatus)}</Badge>
      {reasons.length ? (
        <span title={reasons.join(' · ')} aria-label={reasons.join(' · ')} className="text-[var(--warning)]">
          <SiteIcon name="alert" size={13} />
        </span>
      ) : null}
    </span>
  )
}

export function PaymentBadge({ o }: { o: Order }) {
  const p = paymentBadge(o)
  return (
    <Badge variant={p.variant} className="normal-case">
      {p.label}
    </Badge>
  )
}

/** Small tag on orders that did not come from the website (Instagram, the shop…). */
export function OriginBadge({ o }: { o: Order }) {
  const from = originOf(o)
  if (from === 'website') return null
  return (
    <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] px-1.5 py-px text-[10px] font-medium text-[var(--brand-text)]">
      {originLabel(from)}
    </span>
  )
}
