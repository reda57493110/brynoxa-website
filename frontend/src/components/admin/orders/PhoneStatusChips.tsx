/** Admin → Orders list (pages/admin/Orders.tsx): status chips on phones, instead of the status list. */
import type { OrderStatus } from '@/types'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { PHONE_STATUS_CHIPS } from './orderListConfig'

export function PhoneStatusChips({
  status,
  orderCount,
  attention,
  count,
  setFilter,
}: {
  status: string
  orderCount: number | undefined
  attention: number
  count: (s: OrderStatus) => number
  setFilter: (patch: Record<string, string | undefined>) => void
}) {
  const tr = useAdminT()
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 md:hidden" role="tablist" aria-label={tr('common.status')}>
      {[{ value: '', label: tr('orders.all'), n: orderCount }, ...(attention ? [{ value: 'attention', label: tr('orders.toDo'), n: attention }] : []), ...PHONE_STATUS_CHIPS.map((c) => ({ value: c.value, label: tr(c.label), n: (c.statuses ?? []).reduce((a, st) => a + count(st), 0) }))]
        .filter((c) => c.value === '' || c.value === status || (c.n ?? 0) > 0)
        .map((c) => (
          <button
            key={c.value || 'all'}
            type="button"
            role="tab"
            aria-selected={status === c.value}
            onClick={() => setFilter({ status: c.value || undefined })}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium',
              status === c.value
                ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]'
                : c.value === 'attention'
                  ? 'border-[color-mix(in_srgb,var(--warning)_50%,transparent)] text-[var(--warning)]'
                  : 'border-[var(--border)] text-[var(--fg-muted)]'
            )}
          >
            {c.label}
            {c.n !== undefined ? <span className="tabular-nums opacity-80">{c.n}</span> : null}
          </button>
        ))}
    </div>
  )
}
