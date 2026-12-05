/** Admin → Orders list (pages/admin/Orders.tsx): the bar at the bottom while orders are selected (slips, bulk status changes). */
import { Button } from '@/components/ui/Button'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useAdminT } from '@/store/adminLangStore'
import { BULK_ACTIONS, type BulkAction } from './orderListConfig'

export function OrdersBulkBar({
  selected,
  onClear,
  printSlips,
  eligible,
  busy,
  setBulk,
}: {
  selected: Set<string>
  onClear: () => void
  printSlips: (ids: string[]) => void
  eligible: (a: BulkAction) => number
  busy: boolean
  setBulk: (a: BulkAction) => void
}) {
  const tr = useAdminT()
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg-elevated)]/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:start-64">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1.5">
        <span className="text-sm font-medium">{tr('orders.selected', { count: selected.size })}</span>
        <button type="button" className="text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]" onClick={onClear}>
          {tr('orders.clear')}
        </button>
        <div className="ms-auto flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" onClick={() => printSlips([...selected])}>
            <SiteIcon name="package" size={14} /> {tr('orders.slips')}
          </Button>
          {BULK_ACTIONS.map((a) =>
            eligible(a) ? (
              <Button
                key={a.status}
                size="sm"
                variant={a.danger ? 'ghost' : 'outline'}
                className={a.danger ? 'text-[var(--danger)]' : undefined}
                disabled={busy}
                onClick={() => setBulk(a)}
              >
                {tr(a.label)}
                {eligible(a) !== selected.size ? ` (${eligible(a)})` : ''}
              </Button>
            ) : null
          )}
        </div>
      </div>
    </div>
  )
}
