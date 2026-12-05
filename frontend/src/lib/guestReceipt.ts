import type { Order } from '@/types'

/**
 * Guest orders placed in this browser tab: the order and its receipt key (proof it was ordered here).
 * Shown on the confirmation page; when the customer then creates an account, signs in or uses Google,
 * useClaimGuestOrders moves these orders into the account. The last 5, this tab only (sessionStorage).
 */
const KEY = 'brynoxa-guest-receipt'
const MAX = 5

export type GuestReceipt = {
  orderNumber: string
  receiptToken: string
  order: Order
}

function readAll(): GuestReceipt[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as GuestReceipt | GuestReceipt[]
    // One receipt (saved before the list existed) or the list
    return (Array.isArray(parsed) ? parsed : [parsed]).filter((r) => r && r.orderNumber && r.receiptToken)
  } catch {
    return []
  }
}

function writeAll(list: GuestReceipt[]) {
  try {
    if (list.length) sessionStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
    else sessionStorage.removeItem(KEY)
  } catch {
    // ignore quota / private mode
  }
}

export function saveGuestReceipt(orderNumber: string, receiptToken: string, order: Order) {
  writeAll([{ orderNumber, receiptToken, order }, ...readAll().filter((r) => r.orderNumber !== orderNumber)])
}

export function loadGuestReceipt(orderNumber: string): GuestReceipt | null {
  return readAll().find((r) => r.orderNumber === orderNumber) ?? null
}

/** Order numbers + receipt keys to move into the account (never the saved order itself). */
export function guestReceiptsToClaim() {
  return readAll().map(({ orderNumber, receiptToken }) => ({ orderNumber, receiptToken }))
}

export function forgetGuestReceipts(orderNumbers: string[]) {
  writeAll(readAll().filter((r) => !orderNumbers.includes(r.orderNumber)))
}
