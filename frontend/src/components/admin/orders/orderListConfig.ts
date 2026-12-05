/** Admin → Orders list (pages/admin/Orders.tsx): date ranges, sorts, bulk actions, phone status chips and small shared helpers (customer name, source label). */
import { ORDER_TRANSITIONS, statusesInGroup } from '@/lib/orderStatus'
import type { Order, OrderStatus, User } from '@/types'
import { at, type AdminKey } from '@/i18n/admin'
import type { OrderOrigin } from '@/lib/orderOrigin'
import { moroccoDay } from '@/lib/moroccoDay'

// Labels are text keys, translated when shown
export const RANGES: { id: string; label: AdminKey; from: () => string }[] = [
  { id: 'today', label: 'orders.range.today', from: () => moroccoDay(0) },
  { id: '7d', label: 'orders.range.7d', from: () => moroccoDay(-6) },
  { id: '30d', label: 'orders.range.30d', from: () => moroccoDay(-29) },
]

export const SORTS: { id: string; label: AdminKey }[] = [
  { id: '', label: 'orders.sort.newest' },
  { id: 'oldest', label: 'orders.sort.oldest' },
  { id: 'total_desc', label: 'orders.sort.totalDesc' },
  { id: 'total_asc', label: 'orders.sort.totalAsc' },
]

/** Statuses that may move to `to` (from the shared transition table). */
const sourcesOf = (to: OrderStatus) =>
  (Object.keys(ORDER_TRANSITIONS) as OrderStatus[]).filter(
    // Partly returned orders are marked delivered one by one (only those never delivered can be)
    (s) => ORDER_TRANSITIONS[s].includes(to) && !(s === 'partially_returned' && to === 'delivered')
  )

/**
 * Bulk status changes, each sent through the normal per-order update (stock, emails, deposit rules).
 * Only moves that need no extra details (a failed delivery needs a reason, a reschedule a date).
 */
export const BULK_ACTIONS: { status: OrderStatus; label: AdminKey; from: OrderStatus[]; danger?: boolean }[] = [
  { status: 'confirmed', label: 'move.confirmed', from: sourcesOf('confirmed') },
  { status: 'no_answer', label: 'status.no_answer', from: sourcesOf('no_answer') },
  { status: 'shipped', label: 'status.shipped', from: sourcesOf('shipped') },
  { status: 'delivered', label: 'status.delivered', from: sourcesOf('delivered') },
  { status: 'cancelled', label: 'orders.bulk.cancel', from: sourcesOf('cancelled'), danger: true },
]

export type BulkAction = (typeof BULK_ACTIONS)[number]

export const control =
  'h-9 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2.5 text-sm text-[var(--fg)] outline-none ring-brand'

/** Where an order came from, in the admin language (ORDER_ORIGIN_LABEL stays English for other screens) */
export const originLabel = (o: OrderOrigin) => at(`orders.origin.${o}`)

export function customerName(o: Order) {
  const user = o.user as User | undefined
  return o.shippingAddress?.fullName || user?.name || '—'
}

/** Status chips on phones (instead of the status list): only the ones with orders, plus the chosen one. */
export const PHONE_STATUS_CHIPS: { value: string; label: AdminKey; statuses?: OrderStatus[] }[] = [
  { value: 'pending', label: 'orders.chip.new', statuses: ['pending'] },
  { value: 'no_answer', label: 'status.no_answer', statuses: ['no_answer'] },
  { value: 'confirmed', label: 'status.confirmed', statuses: ['confirmed'] },
  { value: 'shipped', label: 'status.shipped', statuses: ['shipped'] },
  { value: 'rescheduled', label: 'status.rescheduled', statuses: ['rescheduled'] },
  { value: 'delivery_failed', label: 'orders.chip.failed', statuses: ['delivery_failed'] },
  { value: 'delivered', label: 'status.delivered', statuses: ['delivered'] },
  { value: 'group:returns', label: 'group.returns', statuses: statusesInGroup('returns') },
  { value: 'cancelled', label: 'status.cancelled', statuses: ['cancelled'] },
]
