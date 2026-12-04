/** Section A of the "Complete your setup" editor (pages/admin/CompleteSetupAdmin.tsx) before a product is chosen: search plus the list of every product with its suggestions. */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { formatCurrency } from '@/lib/format'
import { useAdminT } from '@/store/adminLangStore'
import { CategoryChips } from './CategoryChips'
import { OverviewRow } from './SetupOverviewRow'
import { Thumb } from './SetupProductBits'
import { toRef } from './setupProduct'
import { useProductSearch, useRemoveSetup } from './useSetupProducts'

export function MainProductPicker({ onPick }: { onPick: (id: string) => void }) {
  const tr = useAdminT()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const search = useProductSearch(query, category)
  const searching = query.trim().length >= 2 || Boolean(category)
  const configured = useQuery({
    queryKey: ['admin-setup-list'],
    queryFn: async () => (await adminApi.setup.list()).data.data,
  })
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; name: string } | null>(null)
  const remove = useRemoveSetup(() => setConfirmRemove(null))
  const all = useQuery({
    queryKey: ['admin-setup-all', category],
    queryFn: async () => (await adminApi.products.list({ category: category || undefined, limit: 100, sort: 'name' })).data.data,
  })
  const setIds = new Set((configured.data ?? []).map((r) => r._id))

  return (
    <div className="space-y-3">
      <div className="relative">
        <SiteIcon name="search" size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr('pe.cs.searchPh')}
          className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] ps-9 pe-3 text-sm outline-none ring-brand"
        />
      </div>
      <CategoryChips value={category} onChange={setCategory} />
      {searching ? (
        <ul className="max-h-[26rem] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
          {search.isLoading ? (
            <li className="flex justify-center py-4"><Spinner /></li>
          ) : search.data?.length ? (
            search.data.map((p) => (
              <li key={p._id}>
                <button type="button" onClick={() => onPick(p._id)} className="flex w-full items-center gap-3 px-3 py-2 text-start hover:bg-[var(--bg-muted)]">
                  <Thumb src={toRef(p).image} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-[11px] text-[var(--fg-muted)]">
                      {p.sku} · {toRef(p).category || '—'} · {formatCurrency(p.price)}
                    </span>
                  </span>
                  <SiteIcon name="chevron-right" size={14} className="shrink-0 text-[var(--fg-muted)]" />
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-3 text-sm text-[var(--fg-muted)]">{tr('pe.cs.noneFound')}</li>
          )}
        </ul>
      ) : null}

      {/* Every product with its suggestions: manual (your picks) and automatic */}
      <div>
        <p className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--fg-muted)]">
          <span>{tr('pe.cs.allProducts')}</span>
          <span className="tabular-nums">{all.data?.length ?? ''}</span>
        </p>
        {all.isLoading ? (
          <div className="flex justify-center py-4"><Spinner /></div>
        ) : all.data?.length ? (
          <ul className="space-y-1.5">
            {all.data.map((p) => (
              <OverviewRow
                key={p._id}
                product={toRef(p)}
                onPick={onPick}
                set={setIds.has(p._id)}
                onRemove={() => setConfirmRemove({ id: p._id, name: p.name })}
              />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[var(--fg-muted)]">{tr('pe.cs.noProduct')}</p>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title={tr('pe.cs.removeTitle')}
        description={tr('pe.cs.removeDesc', { name: confirmRemove?.name ?? tr('pe.cs.thisProduct') })}
        confirmLabel={tr('pe.cs.remove')}
        loading={remove.isPending}
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => confirmRemove && remove.mutate(confirmRemove.id)}
      />
    </div>
  )
}
