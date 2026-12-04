/** Shared helpers for Admin → Profit (pages/admin/Profit.tsx) and its tab / panel parts in this folder. */
import { formatCurrency } from '@/lib/format'
import { moroccoDay } from '@/lib/moroccoDay'
import { at } from '@/i18n/admin'
import type { ExpenseCategory, ProfitOrderKind } from '@/types'

export const KIND_LABEL: Record<ProfitOrderKind, string> = {
  get sale() { return at('money.kind.sale') },
  get failed() { return at('money.kind.failed') },
  get open() { return at('money.kind.open') },
  get cancelled() { return at('money.kind.cancelled') },
}
export const KIND_TONE: Record<ProfitOrderKind, string> = {
  sale: 'bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]',
  failed: 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]',
  open: 'bg-[var(--bg-muted)] text-[var(--fg-muted)]',
  cancelled: 'bg-[var(--bg-muted)] text-[var(--fg-muted)]',
}

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  get ads() { return at('money.exp.ads') },
  get packaging() { return at('money.exp.packaging') },
  get delivery() { return at('money.exp.delivery') },
  get rent() { return at('money.exp.rent') },
  get salaries() { return at('money.exp.salaries') },
  get tools() { return at('money.exp.tools') },
  get other() { return at('money.exp.other') },
}

export const money = (n: number) => formatCurrency(n)
export const signed = (n: number) => (n < 0 ? `−${formatCurrency(Math.abs(n))}` : formatCurrency(n))
export const todayKey = () => moroccoDay()

/** Parses a DH amount typed by staff; '' → null. */
export function parseAmount(v: string): number | null | undefined {
  const s = v.trim().replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
