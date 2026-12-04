import { StatCard, cardClass } from '@/components/admin/customers/shared'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { InventorySummary } from '@/types'
import { SellableBar } from './ProductBadges'
import { useAdminT } from '@/store/adminLangStore'

export function DashboardSummary({
  summary,
  lowActive,
  onLowStock,
}: {
  summary: InventorySummary
  lowActive: boolean
  onLowStock: () => void
}) {
  const tr = useAdminT()
  const u = summary.units
  const cards: { label: string; value: number | string; hint?: string }[] = [
    { label: tr('inv.pb.available'), value: u.sellable },
    { label: tr('inv.bk.reserved'), value: u.reserved },
    { label: tr('inv.pb.awaitingInspection'), value: u.awaitingInspection },
    { label: tr('inv.pb.returned'), value: u.returned },
    { label: tr('inv.bk.defective'), value: u.defective },
    { label: tr('inv.rs.inRepair'), value: u.underRepair },
    { label: tr('inv.condRefurbished'), value: u.refurbishedAvailable, hint: tr('inv.pb.available') },
    { label: tr('inv.condUsed'), value: u.usedAvailable, hint: tr('inv.pb.available') },
    ...u.custom.map((c) => ({ label: c.name, value: c.units, hint: tr('inv.custom') })),
    { label: tr('inv.bk.writtenOff'), value: u.writtenOff, hint: tr('inv.notInStock') },
  ]

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className={cn(cardClass, 'min-w-0 p-3 sm:p-4')}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-[var(--fg-muted)]">{tr('inv.inStock')}</p>
              <p className="mt-1 font-display text-lg font-semibold sm:text-xl">{u.physical}</p>
            </div>
            <p className="text-[11px] text-[var(--fg-muted)]">{tr('inv.physicalHint')}</p>
          </div>
          <div className="mt-3">
            <SellableBar sellable={u.sellable} nonSellable={u.nonSellable} />
          </div>
        </div>
        <StatCard
          label={tr('inv.stockValue')}
          value={formatCurrency(summary.value.total)}
          hint={
            summary.value.uncostedUnits > 0 ? (
              <span className="text-[var(--warning)]">{tr('inv.noCostUnits', { count: summary.value.uncostedUnits })}</span>
            ) : undefined
          }
        />
        <StatCard
          label={tr('inv.lowStock')}
          value={summary.lowStockProducts}
          hint={lowActive ? tr('inv.filterOn') : tr('inv.tapToFilter')}
          onClick={onLowStock}
          active={lowActive}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c, i) => (
          <StatCard key={`${i}-${c.label}`} label={c.label} value={c.value} hint={c.hint} />
        ))}
      </div>
    </div>
  )
}
