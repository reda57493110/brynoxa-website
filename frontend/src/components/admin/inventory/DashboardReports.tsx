import { Section, KV, cardClass } from '@/components/admin/customers/shared'
import { formatCurrency, formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { InventorySummary } from '@/types'
import { pctText } from './ProductLabels'
import { useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'

const CONDITIONS: { key: string; label: AdminKey }[] = [
  { key: 'new', label: 'inv.condNew' },
  { key: 'refurbished', label: 'inv.condRefurbished' },
  { key: 'used', label: 'inv.condUsed' },
]

function Uncosted({ n }: { n: number }) {
  const tr = useAdminT()
  if (n <= 0) return null
  return <span className="ms-1 text-[11px] text-[var(--warning)]">{tr('inv.plusNoCost', { count: n })}</span>
}

export function DashboardReports({ summary }: { summary: InventorySummary }) {
  const tr = useAdminT()
  const { value, reports } = summary
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Section title={tr('inv.valueByCondition')}>
          <dl className="divide-y divide-[var(--border)]">
            {CONDITIONS.map((c) => {
              const row = value.byCondition[c.key] ?? { units: 0, value: 0, uncostedUnits: 0 }
              return (
                <KV key={c.key} label={tr(c.label)}>
                  <span className="text-[var(--fg-muted)]">{tr('inv.unitsShort', { count: row.units })} · </span>
                  {formatCurrency(row.value)}
                  <Uncosted n={row.uncostedUnits} />
                </KV>
              )
            })}
            <KV label={tr('inv.bk.defective')}>{formatCurrency(value.defective)}</KV>
          </dl>
        </Section>
        <Section title={tr('inv.navRepairs')}>
          <dl className="divide-y divide-[var(--border)]">
            <KV label={tr('inv.repOpen')}>{reports.repairs.open}</KV>
            <KV label={tr('inv.repClosed')}>{reports.repairs.closed}</KV>
            <KV label={tr('inv.repSuccess')}>{pctText(reports.repairs.successRate)}</KV>
            <KV label={tr('inv.cost')}>{formatCurrency(reports.repairs.cost)}</KV>
          </dl>
        </Section>
        <Section title={tr('inv.writeOffs')}>
          <dl className="divide-y divide-[var(--border)]">
            <KV label={tr('inv.units')}>{reports.writeOffs.units}</KV>
            <KV label={tr('inv.value')}>
              {formatCurrency(reports.writeOffs.value)}
              <Uncosted n={reports.writeOffs.uncostedUnits} />
            </KV>
          </dl>
        </Section>
        <Section title={tr('inv.customerReturns')}>
          <dl>
            <KV label={tr('inv.unitsReturned')}>{reports.customerReturns.units}</KV>
          </dl>
        </Section>
      </div>

      <Section title={tr('inv.suppliers')}>
        {reports.suppliers.length ? (
          <>
          {/* Phones: one card per supplier */}
          <ul className={cn(cardClass, 'divide-y divide-[var(--border)] text-sm sm:hidden')}>
            {reports.suppliers.map((s) => (
              <li key={s.supplier} className="px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate font-medium">{s.supplier}</span>
                  <span
                    className={cn('shrink-0 text-xs', (s.defectRate ?? 0) >= 10 ? 'font-semibold text-[var(--danger)]' : 'text-[var(--fg-muted)]')}
                  >
                    {tr('inv.pctFaulty', { pct: pctText(s.defectRate) })}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  {tr('inv.supplierLine', { deliveries: s.deliveries, units: s.units, faulty: s.faulty })}
                  {s.lastDelivery ? ` · ${tr('inv.lastOn', { date: formatDate(s.lastDelivery) })}` : ''}
                </p>
              </li>
            ))}
          </ul>
          <div className={cn(cardClass, 'hidden min-w-0 overflow-x-auto sm:block')}>
            <table className="w-full min-w-[640px] text-start text-sm">
              <thead className="bg-[var(--bg-muted)] text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className="px-3 py-2.5 font-medium">{tr('inv.supplier')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{tr('inv.deliveries')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{tr('inv.units')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{tr('inv.faulty')}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{tr('inv.defectRate')}</th>
                  <th className="px-3 py-2.5 font-medium">{tr('inv.lastDelivery')}</th>
                </tr>
              </thead>
              <tbody>
                {reports.suppliers.map((s) => (
                  <tr key={s.supplier} className="border-t border-[var(--border)]">
                    <td className="max-w-[14rem] truncate px-3 py-2.5 font-medium">{s.supplier}</td>
                    <td className="px-3 py-2.5 text-right">{s.deliveries}</td>
                    <td className="px-3 py-2.5 text-right">{s.units}</td>
                    <td className="px-3 py-2.5 text-right">{s.faulty}</td>
                    <td
                      className={cn(
                        'px-3 py-2.5 text-right',
                        (s.defectRate ?? 0) >= 10 && 'font-semibold text-[var(--danger)]'
                      )}
                    >
                      {pctText(s.defectRate)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{s.lastDelivery ? formatDate(s.lastDelivery) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('inv.noDeliveries')}</p>
        )}
      </Section>
    </div>
  )
}
