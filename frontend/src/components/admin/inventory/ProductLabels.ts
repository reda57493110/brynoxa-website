import type { BadgeVariant } from '@/components/ui/Badge'
import type { InventoryStatusDef, MovementType, ProductCondition } from '@/types'
import { at } from '@/i18n/admin'

/** Short, readable names for every inventory status. */
export const BUCKET_LABELS: Record<string, string> = {
  get available() {
    return at('inv.pb.available')
  },
  get reserved() {
    return at('inv.bk.reserved')
  },
  get awaitingInspection() {
    return at('inv.pb.awaitingInspection')
  },
  get returned() {
    return at('inv.pb.returned')
  },
  get defective() {
    return at('inv.bk.defective')
  },
  get underRepair() {
    return at('inv.rs.inRepair')
  },
  get writtenOff() {
    return at('inv.bk.writtenOff')
  },
  get external() {
    return at('inv.pb.external')
  },
  get sold() {
    return at('inv.bk.sold')
  },
}

export function bucketLabel(bucket: string, statuses?: InventoryStatusDef[]) {
  if (bucket.startsWith('custom:')) {
    const id = bucket.slice(7)
    return statuses?.find((s) => s.id === id)?.name || at('inv.customStatus')
  }
  return BUCKET_LABELS[bucket] || bucket
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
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

export const CONDITION_META: Record<ProductCondition, { label: string; variant: BadgeVariant }> = {
  new: {
    get label() {
      return at('inv.condNew')
    },
    variant: 'success',
  },
  refurbished: {
    get label() {
      return at('inv.condRefurbished')
    },
    variant: 'brand',
  },
  used: {
    get label() {
      return at('inv.condUsed')
    },
    variant: 'warning',
  },
}

export function pctText(v: number | null | undefined) {
  return v === null || v === undefined ? '—' : `${Math.round(v * 10) / 10}%`
}
