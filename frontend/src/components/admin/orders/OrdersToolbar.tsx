/** Admin → Orders list (pages/admin/Orders.tsx): search box and the status / date / source / sort filters. */
import { MANUAL_ORDER_ORIGINS } from '@/lib/orderOrigin'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { ORDER_GROUPS, orderStatusLabel, statusesInGroup, type OrderStatusGroup } from '@/lib/orderStatus'
import type { OrderStatus } from '@/types'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { RANGES, SORTS, control, originLabel } from './orderListConfig'

export function OrdersToolbar({
  params,
  q,
  setQ,
  status,
  from,
  to,
  sort,
  origin,
  moreFilters,
  setMoreFilters,
  customDates,
  quickRange,
  onRange,
  setFilter,
  orderCount,
  attention,
  count,
  groupCount,
  filtered,
  onClear,
}: {
  params: URLSearchParams
  q: string
  setQ: (q: string) => void
  status: string
  from: string
  to: string
  sort: string
  origin: string
  moreFilters: boolean
  setMoreFilters: (fn: (v: boolean) => boolean) => void
  customDates: boolean
  quickRange: string | undefined
  onRange: (value: string) => void
  setFilter: (patch: Record<string, string | undefined>) => void
  orderCount: number | undefined
  attention: number
  count: (s: OrderStatus) => number
  groupCount: (g: OrderStatusGroup) => number
  filtered: boolean
  onClear: () => void
}) {
  const tr = useAdminT()
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <form
        className="relative min-w-0 basis-full sm:flex-[1_1_14rem] sm:basis-auto"
        onSubmit={(e) => {
          e.preventDefault()
          setFilter({ q: q.trim() || undefined })
        }}
      >
        <SiteIcon name="search" size={15} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
        <input
          type="search"
          aria-label={tr('orders.searchAria')}
          placeholder={tr('orders.searchPlaceholder')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={cn(control, 'w-full ps-8 pe-24 md:pe-2.5')}
        />
        <button
          type="button"
          onClick={() => setMoreFilters((v) => !v)}
          aria-expanded={moreFilters}
          className="absolute end-1 top-1/2 inline-flex h-7 -translate-y-1/2 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--brand-text)] md:hidden"
        >
          <SiteIcon name="sliders" size={13} /> {tr('orders.filters')}
          {[from || to, params.get('origin'), sort].filter(Boolean).length ? (
            <span className="rounded-full bg-[var(--brand)] px-1.5 text-[10px] text-[var(--brand-fg)]">{[from || to, params.get('origin'), sort].filter(Boolean).length}</span>
          ) : null}
        </button>
      </form>
      <select
        aria-label={tr('common.status')}
        value={status}
        onChange={(e) => setFilter({ status: e.target.value || undefined })}
        className={cn(control, 'hidden flex-[1_1_9rem] sm:flex-none md:block')}
      >
        <option value="">{tr('orders.allStatuses', { count: orderCount ?? '—' })}</option>
        <option value="attention">{tr('orders.needsAttentionOpt', { count: attention })}</option>
        {ORDER_GROUPS.map((g) => (
          <optgroup key={g.id} label={g.label}>
            {statusesInGroup(g.id).length > 1 ? (
              <option value={`group:${g.id}`}>
                {tr('orders.allGroup', { group: g.label.toLowerCase(), count: groupCount(g.id) })}
              </option>
            ) : null}
            {statusesInGroup(g.id).map((s) => (
              <option key={s} value={s}>
                {orderStatusLabel(s)} ({count(s)})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <select
        aria-label={tr('common.date')}
        value={customDates ? 'custom' : (quickRange ?? '')}
        onChange={(e) => onRange(e.target.value)}
        className={cn(control, 'flex-[1_1_8rem] sm:flex-none', !moreFilters && 'hidden md:block')}
      >
        <option value="">{tr('orders.anyDate')}</option>
        {RANGES.map((r) => (
          <option key={r.id} value={r.id}>
            {tr(r.label)}
          </option>
        ))}
        <option value="custom">{tr('orders.custom')}</option>
      </select>
      {customDates ? (
        <span className="flex min-w-0 items-center gap-1">
          <input
            type="date"
            aria-label={tr('orders.from')}
            value={from}
            max={to || undefined}
            onChange={(e) => setFilter({ from: e.target.value || undefined })}
            className={cn(control, 'w-[9.5rem]')}
          />
          <span className="text-xs text-[var(--fg-muted)]">–</span>
          <input
            type="date"
            aria-label={tr('orders.to')}
            value={to}
            min={from || undefined}
            onChange={(e) => setFilter({ to: e.target.value || undefined })}
            className={cn(control, 'w-[9.5rem]')}
          />
        </span>
      ) : null}
      <select
        aria-label={tr('orders.source')}
        value={origin}
        onChange={(e) => setFilter({ origin: e.target.value || undefined })}
        className={cn(control, 'flex-[1_1_8rem] sm:flex-none', !moreFilters && 'hidden md:block')}
      >
        <option value="">{tr('orders.allSources')}</option>
        <option value="website">{tr('orders.origin.website')}</option>
        <option value="other_channels">{tr('orders.otherChannels')}</option>
        {MANUAL_ORDER_ORIGINS.map((o) => (
          <option key={o} value={o}>
            {originLabel(o)}
          </option>
        ))}
      </select>
      <select
        aria-label={tr('orders.sort')}
        value={sort}
        onChange={(e) => setFilter({ sort: e.target.value || undefined })}
        className={cn(control, 'flex-[1_1_8rem] sm:flex-none', !moreFilters && 'hidden md:block')}
      >
        {SORTS.map((s) => (
          <option key={s.id} value={s.id}>
            {tr(s.label)}
          </option>
        ))}
      </select>
      {filtered ? (
        <button
          type="button"
          className="h-9 px-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
          onClick={onClear}
        >
          {tr('orders.clear')}
        </button>
      ) : null}
    </div>
  )
}
