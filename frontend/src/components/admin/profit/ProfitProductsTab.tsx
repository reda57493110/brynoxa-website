/** Admin → Profit → Products tab: profit per product sold, inline cost price inputs, and the products that still have no cost. Used by pages/admin/Profit.tsx. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { SafeImage } from '@/components/ui/SafeImage'
import { Panel } from '@/components/admin/Panel'
import { optimizedImageUrl } from '@/lib/image'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { ProfitReport } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { money, parseAmount, signed } from './profitFormat'

/** Inline "set cost price" for a product; also fills past orders that had no cost. */
function CostInput({ productId, initial }: { productId: string; initial?: number | null }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [value, setValue] = useState(initial != null ? String(initial) : '')
  const parsed = parseAmount(value)
  const save = useMutation({
    mutationFn: (cost: number) => adminApi.profit.setProductCost(productId, { costPrice: cost }, true),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      const n = res.data.data.ordersUpdated
      toast.success(n ? tr(n === 1 ? 'money.cost.savedOne' : 'money.cost.savedMany', { count: n }) : tr('money.cost.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <form
      className="flex items-center justify-end gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (typeof parsed === 'number') save.mutate(parsed)
      }}
    >
      <input
        inputMode="decimal"
        aria-label={tr('money.cost.aria')}
        placeholder={tr('money.cost.ph')}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 w-24 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-right text-sm tabular-nums outline-none focus:border-[var(--brand)]"
      />
      <Button type="submit" size="sm" variant="outline" className="h-8" loading={save.isPending} disabled={typeof parsed !== 'number'}>
        {tr('money.save')}
      </Button>
    </form>
  )
}

function ProductThumb({ image, name }: { image?: string; name: string }) {
  return (
    <span className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-muted)]">
      {image ? <SafeImage src={optimizedImageUrl(image, 96)} alt={name} className="size-full object-cover" /> : null}
    </span>
  )
}

export function ProductsTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  return (
    <div className="space-y-4">
      <Panel title={tr('money.prod.title')} description={tr('money.prod.desc')}>
        {r.products.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.noDelivered')}</p>
        ) : (
          <>
          {/* Phones: one line per product */}
          <ul className="-mx-3 divide-y divide-[var(--border)] sm:hidden">
            {r.products.map((p) => (
              <li key={p.productId} className="px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ProductThumb image={p.image} name={p.name} />
                  <div className="min-w-0 flex-1">
                    {p.exists ? (
                      <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-1 text-sm font-medium hover:text-[var(--brand-text)]">
                        {p.name}
                      </Link>
                    ) : (
                      <span className="line-clamp-1 text-sm font-medium">{p.name}</span>
                    )}
                    <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                      {tr('money.soldLine', { count: p.units, amount: money(p.revenue) })}
                      {!p.missingCost ? <span className="text-[var(--danger)]"> · −{money(p.cost)}</span> : null}
                    </p>
                  </div>
                  {!p.missingCost ? (
                    <div className="shrink-0 text-end">
                      <p className={cn('text-sm font-semibold tabular-nums', p.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>{signed(p.profit)}</p>
                      {p.margin !== null ? <p className="text-[10px] text-[var(--fg-muted)]">{tr('money.marginPct', { pct: p.margin })}</p> : null}
                    </div>
                  ) : null}
                </div>
                {p.missingCost ? (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--warning)]">{tr('money.noCostPrice')}</span>
                    {p.exists ? <CostInput productId={p.productId} initial={p.costPrice} /> : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="-mx-3 hidden overflow-x-auto sm:-mx-5 sm:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-start text-xs text-[var(--fg-muted)]">
                  <th className="px-3 py-2 font-medium sm:ps-5">{tr('money.col.product')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.sold')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.sales')}</th>
                  <th className="px-2 py-2 text-right font-medium">{tr('money.col.cost')}</th>
                  <th className="px-3 py-2 text-right font-medium sm:pe-5">{tr('money.col.profit')}</th>
                </tr>
              </thead>
              <tbody>
                {r.products.map((p) => (
                  <tr key={p.productId} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 sm:ps-5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProductThumb image={p.image} name={p.name} />
                        {p.exists ? (
                          <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-2 min-w-0 font-medium hover:text-[var(--brand-text)]">
                            {p.name}
                          </Link>
                        ) : (
                          <span className="line-clamp-2 min-w-0 font-medium">{p.name}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{p.units}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{money(p.revenue)}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
                      {p.missingCost ? (
                        p.exists ? (
                          <CostInput productId={p.productId} initial={p.costPrice} />
                        ) : (
                          <span className="text-[var(--warning)]">{tr('money.noCost')}</span>
                        )
                      ) : (
                        <span className="text-[var(--danger)]">−{money(p.cost)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-right tabular-nums sm:pe-5">
                      {p.missingCost ? (
                        <span className="text-xs text-[var(--fg-muted)]">{tr('money.setCost')}</span>
                      ) : (
                        <>
                          <span className={cn('font-semibold', p.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]')}>{signed(p.profit)}</span>
                          {p.margin !== null ? <span className="block text-[10px] text-[var(--fg-muted)]">{tr('money.marginPct', { pct: p.margin })}</span> : null}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>

      {r.productsWithoutCost.length > 0 ? (
        <Panel
          title={tr('money.without.title', { count: `${r.productsWithoutCost.length}${r.productsWithoutCost.length === 50 ? '+' : ''}` })}
          description={tr('money.without.desc')}
        >
          <ul className="divide-y divide-[var(--border)]">
            {r.productsWithoutCost.map((p) => (
              <li key={p.productId} className="flex items-center gap-2.5 py-2">
                <ProductThumb image={p.image} name={p.name} />
                <div className="min-w-0 flex-1">
                  <Link to={`/admin/products/${p.productId}/edit`} className="line-clamp-1 text-sm font-medium hover:text-[var(--brand-text)]">
                    {p.name}
                  </Link>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {tr('money.sellsFor', { amount: money(p.price) })}
                    {p.sku ? ` · ${p.sku}` : ''}
                  </p>
                </div>
                <CostInput productId={p.productId} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  )
}
