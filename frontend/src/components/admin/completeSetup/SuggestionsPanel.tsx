/** Suggestions panel of the "Complete your setup" editor (pages/admin/CompleteSetupAdmin.tsx, section B). */
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Product } from '@/types'
import { useAdminShopTexts, useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'
import { Thumb } from './SetupProductBits'
import { kindLabel, toRef } from './setupProduct'

/** Why a product is suggested for the main product */
const WHY: Record<string, AdminKey> = {
  together: 'pe.why.together',
  compatible: 'pe.why.compatible',
  gaming: 'pe.why.gaming',
  bestseller: 'pe.why.bestseller',
  featured: 'pe.why.featured',
  fits: 'pe.why.fits',
}

/**
 * Suggestions for the main product (what completes it, compatible, bought together, best
 * sellers), each with the reason: tick what to keep and approve — they join the list above, then
 * Save. "Add" takes one; ✕ stops suggesting it for this product.
 */
export function SuggestionsPanel({
  items,
  full,
  onApprove,
  onAdd,
  onHide,
}: {
  items: Product[]
  full: boolean
  onApprove: (list: Product[]) => void
  onAdd: (p: Product) => void
  onHide: (p: Product) => void
}) {
  useAdminShopTexts()
  const tr = useAdminT()
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const kept = items.filter((p) => !skip.has(p._id))
  const toggle = (id: string) =>
    setSkip((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  return (
    <div className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--brand)_35%,var(--border))] bg-[color-mix(in_srgb,var(--brand)_4%,transparent)] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold">{tr('pe.cs.suggestions')} · {items.length}</p>
        <button type="button" onClick={() => setSkip(skip.size ? new Set() : new Set(items.map((p) => p._id)))} className="text-xs font-medium text-[var(--brand-text)] hover:underline">
          {skip.size ? tr('pe.cs.tickAll') : tr('pe.cs.untickAll')}
        </button>
      </div>
      <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
        {tr('pe.cs.suggestionsHint')}
      </p>
      <ul className="mt-2 space-y-1.5">
        {items.map((p) => {
          const on = !skip.has(p._id)
          return (
            <li key={p._id} className={cn('flex items-center gap-2 rounded-xl border bg-[var(--bg)] p-2 transition', on ? 'border-[var(--border)]' : 'border-dashed border-[var(--border)] opacity-55')}>
              <input type="checkbox" checked={on} onChange={() => toggle(p._id)} aria-label={tr('pe.cs.keep', { name: p.name })} className="size-4 shrink-0 accent-[var(--brand)]" />
              <Thumb src={toRef(p).image} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">{kindLabel(p.setupKind)}</span>
                <span className="block truncate text-sm">{p.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-[11px]">
                  <span className="font-semibold text-[var(--brand-text)]">{tr(WHY[p.setupWhy ?? 'fits'] ?? WHY.fits)}</span>
                  <span className="tabular-nums text-[var(--fg-muted)]">{formatCurrency(p.price)}</span>
                </span>
              </span>
              <Button size="sm" variant="outline" className="h-8" disabled={full} onClick={() => onAdd(p)}>
                <SiteIcon name="plus" size={13} /> {tr('pe.add')}
              </Button>
              <button
                type="button"
                onClick={() => onHide(p)}
                aria-label={tr('pe.cs.hide', { name: p.name })}
                title={tr('pe.cs.hideTitle')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
              >
                <SiteIcon name="close" size={14} />
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!kept.length || full} onClick={() => onApprove(kept)}>
          <SiteIcon name="check" size={13} /> {tr('pe.cs.approve', { count: kept.length })}
        </Button>
        <span className="text-[11px] text-[var(--fg-muted)]">{tr('pe.cs.untilSave')}</span>
      </div>
    </div>
  )
}
