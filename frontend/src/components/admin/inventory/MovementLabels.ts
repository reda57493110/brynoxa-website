import type { QueryClient } from '@tanstack/react-query'
import type { BadgeVariant } from '@/components/ui/Badge'
import type { MovementType, RepairRecord, RepairStatus, ReturnOutcome, StockMovement } from '@/types'
import { hasPermission } from '@/lib/permissions'
import { useAuthStore } from '@/store/authStore'
import { at } from '@/i18n/admin'

/** Shared labels / helpers for the inventory receive, returns, repairs and stock-log pages. */

export const invCard = 'min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] sm:rounded-2xl'

export const nativeSelect =
  'h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] px-3 text-sm text-[var(--fg)] outline-none ring-brand'

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  get 'supplier-receipt'() {
    return at('inv.mvDelivery')
  },
  get 'customer-return'() {
    return at('inv.mvCustomerReturn')
  },
  get 'order-reservation'() {
    return at('inv.mvReserved')
  },
  get 'order-dispatch'() {
    return at('inv.mvShipped')
  },
  get 'reservation-release'() {
    return at('inv.mvReleased')
  },
  get 'condition-change'() {
    return at('inv.mvStatusChange')
  },
  get 'repair-transfer'() {
    return at('inv.mvToRepair')
  },
  get 'repair-completion'() {
    return at('inv.mvRepairDone')
  },
  get 'listing-transfer'() {
    return at('inv.mvToListing')
  },
  get 'stock-adjustment'() {
    return at('inv.mvAdjustment')
  },
  get 'write-off'() {
    return at('inv.mvWriteOff')
  },
}

const BUCKET_LABELS: Record<string, string> = {
  get available() {
    return at('inv.bk.available')
  },
  get reserved() {
    return at('inv.bk.reserved')
  },
  get awaitingInspection() {
    return at('inv.bk.awaitingInspection')
  },
  get returned() {
    return at('inv.bk.returned')
  },
  get defective() {
    return at('inv.bk.defective')
  },
  get underRepair() {
    return at('inv.bk.underRepair')
  },
  get writtenOff() {
    return at('inv.bk.writtenOff')
  },
  get sold() {
    return at('inv.bk.sold')
  },
  get external() {
    return at('inv.bk.external')
  },
}

/** Friendly name for a bucket, 'external' or 'custom:<id>'. */
export function bucketLabel(bucket: string | undefined | null): string {
  if (!bucket) return '—'
  if (bucket.startsWith('custom:')) return bucket.slice('custom:'.length)
  return BUCKET_LABELS[bucket] ?? bucket
}

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  get 'awaiting-diagnosis'() {
    return at('inv.rs.awaitingDiagnosis')
  },
  get 'awaiting-parts'() {
    return at('inv.rs.awaitingParts')
  },
  get 'in-repair'() {
    return at('inv.rs.inRepair')
  },
  get 'repair-completed'() {
    return at('inv.rs.repairCompleted')
  },
  get 'qc-pending'() {
    return at('inv.rs.qcPending')
  },
  get 'qc-passed'() {
    return at('inv.rs.qcPassed')
  },
  get 'qc-failed'() {
    return at('inv.rs.qcFailed')
  },
}

export function repairStatusVariant(status: RepairStatus): BadgeVariant {
  switch (status) {
    case 'qc-passed':
      return 'success'
    case 'qc-failed':
      return 'danger'
    case 'repair-completed':
    case 'qc-pending':
      return 'brand'
    case 'awaiting-parts':
      return 'warning'
    default:
      return 'default'
  }
}

export const REPAIR_SOURCE_LABELS: Record<RepairRecord['source'], string> = {
  get receipt() {
    return at('inv.src.receipt')
  },
  get return() {
    return at('inv.src.return')
  },
  get stock() {
    return at('inv.src.stock')
  },
}

export const RETURN_OUTCOME_LABELS: Record<ReturnOutcome, string> = {
  get 'restock-new'() {
    return at('inv.ro.restockNew')
  },
  get used() {
    return at('inv.ro.used')
  },
  get repair() {
    return at('inv.ro.repair')
  },
  get defective() {
    return at('inv.bk.defective')
  },
  get 'write-off'() {
    return at('inv.bk.writtenOff')
  },
}

export const FINAL_STATUS_LABELS: Record<NonNullable<RepairRecord['finalStatus']>, string> = {
  get new() {
    return at('inv.fs.new')
  },
  get refurbished() {
    return at('inv.condRefurbished')
  },
  get used() {
    return at('inv.condUsed')
  },
  get defective() {
    return at('inv.bk.defective')
  },
  get 'write-off'() {
    return at('inv.bk.writtenOff')
  },
}

type ByRef = { _id: string; name?: string } | string | undefined | null

export function byName(by: ByRef): string {
  if (!by) return '—'
  if (typeof by === 'string') return at('inv.staff')
  return by.name || at('inv.staff')
}

/** One value per line or comma; trimmed, de-duplicated. */
export function parseList(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  )
}

export function todayInput(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Refresh everything that shows stock after a server-side inventory change. */
export function invalidateInventory(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['admin-inventory'] })
  qc.invalidateQueries({ queryKey: ['admin-products'] })
  qc.invalidateQueries({ queryKey: ['admin-product'] })
}

/** Approving repaired units for sale and write-offs need 'inventory:approve'. */
export function useCanApprove(): boolean {
  const role = useAuthStore((s) => s.user?.role)
  return hasPermission(role, 'inventory:approve')
}

export function returnCustomerName(c: { name?: string; email?: string } | string | undefined | null): string {
  if (!c) return '—'
  if (typeof c === 'string') return at('inv.customer')
  return c.name || c.email || at('inv.customer')
}

export function movementProduct(m: StockMovement) {
  return typeof m.product === 'string' ? { _id: m.product, name: m.sku, sku: m.sku } : m.product
}

export const movementTypeLabel = (t: StockMovement['type']) => MOVEMENT_TYPE_LABELS[t] ?? t
