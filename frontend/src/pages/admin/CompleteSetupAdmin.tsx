import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { SetupProductRef } from '@/types'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { useAdminShopTexts, useAdminT } from '@/store/adminLangStore'
import { CategoryChips } from '@/components/admin/completeSetup/CategoryChips'
import { MainProductPicker } from '@/components/admin/completeSetup/MainProductPicker'
import { Availability, SectionCard, Thumb } from '@/components/admin/completeSetup/SetupProductBits'
import { SuggestionsPanel } from '@/components/admin/completeSetup/SuggestionsPanel'
import { kindLabel, toRef } from '@/components/admin/completeSetup/setupProduct'
import { useProductSearch, useRemoveSetup } from '@/components/admin/completeSetup/useSetupProducts'

const MAX_ITEMS = 12

type Row = { product: SetupProductRef; enabled: boolean }

/* ---------- Page ---------- */

/** `embedded`: shown as the "Complete your setup" tab of Admin → Products (no page title) */
export function CompleteSetupAdmin({ embedded = false }: { embedded?: boolean } = {}) {
  useAdminShopTexts()
  const qc = useQueryClient()
  const tr = useAdminT()
  const [params, setParams] = useSearchParams()
  const productId = params.get('product') || ''
  const [rows, setRows] = useState<Row[]>([])
  const [fill, setFill] = useState(false)
  const [hiddenList, setHiddenList] = useState<SetupProductRef[]>([])
  const [off, setOff] = useState(false)
  const [addQuery, setAddQuery] = useState('')
  const [addCategory, setAddCategory] = useState('')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [pendingSwitch, setPendingSwitch] = useState<string | null>(null)
  const addSearch = useProductSearch(addQuery, addCategory)
  const [confirmReset, setConfirmReset] = useState(false)
  const removeSetup = useRemoveSetup(() => setConfirmReset(false))
  const addSearching = addQuery.trim().length >= 2 || Boolean(addCategory)

  const detail = useQuery({
    queryKey: ['admin-setup', productId],
    queryFn: async () => (await adminApi.setup.get(productId)).data.data,
    enabled: Boolean(productId),
  })

  // Load the saved list into the editor
  // One comparable value for "what customers get": picks (+ auto-fill), hidden ones, or nothing
  const keyOf = (items: Row[], f: boolean, hidden: SetupProductRef[], o: boolean) =>
    JSON.stringify({
      i: items.map((r) => [r.product._id, r.enabled]),
      f: items.length ? f : null,
      h: hidden.map((h) => h._id).sort(),
      o: items.length ? false : o,
    })
  const savedKey = detail.data ? keyOf(detail.data.items, detail.data.fillWithAutomatic, detail.data.hidden ?? [], Boolean(detail.data.off)) : ''
  const resetEditor = () => {
    if (!detail.data) return
    setRows(detail.data.items)
    // No picks yet: start with "only my products"; the switch only matters once there are some
    setFill(detail.data.items.length ? detail.data.fillWithAutomatic : false)
    setHiddenList(detail.data.hidden ?? [])
    setOff(Boolean(detail.data.off))
  }
  useEffect(() => {
    resetEditor()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey])

  const currentKey = keyOf(rows, fill, hiddenList, off)
  const dirty = Boolean(detail.data) && currentKey !== savedKey

  // Don't lose unsaved changes when leaving the page (closing the tab or clicking a menu link)
  useUnsavedGuard(dirty)

  const save = useMutation({
    mutationFn: () =>
      adminApi.setup.save(productId, {
        items: rows.map((r) => ({ productId: r.product._id, enabled: r.enabled })),
        fillWithAutomatic: fill,
        hidden: hiddenList.map((h) => h._id),
        off: !rows.length && off,
      }),
    onSuccess: (res) => {
      qc.setQueryData(['admin-setup', productId], res.data.data)
      void qc.invalidateQueries({ queryKey: ['admin-setup-list'] })
      void qc.invalidateQueries({ queryKey: ['products', 'recommendations', productId] })
      toast.success(tr('pe.cs.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const selectProduct = (id: string) => {
    if (dirty && id !== productId) {
      setPendingSwitch(id)
      return
    }
    setParams(id ? { product: id } : {})
    setAddQuery('')
    setAddCategory('')
  }

  const ids = useMemo(() => new Set(rows.map((r) => r.product._id)), [rows])
  const full = rows.length >= MAX_ITEMS
  const add = (p: SetupProductRef) => {
    if (p._id === productId || ids.has(p._id) || full) return
    setRows((list) => [...list, { product: p, enabled: true }])
    setHiddenList((list) => list.filter((x) => x._id !== p._id))
    setOff(false)
  }
  // Hide an automatic suggestion for this product (adding it as a pick later un-hides it)
  const hide = (p: SetupProductRef) => setHiddenList((list) => (list.some((x) => x._id === p._id) ? list : [...list, p]))
  const hiddenIds = new Set(hiddenList.map((h) => h._id))
  const visibleAutomatic = (detail.data?.automatic.items ?? []).filter((p) => !hiddenIds.has(p._id) && !ids.has(p._id))

  const move = (from: number, to: number) =>
    setRows((list) => {
      if (to < 0 || to >= list.length) return list
      const next = [...list]
      const [r] = next.splice(from, 1)
      next.splice(to, 0, r)
      return next
    })

  const main = detail.data?.product
  const automatic = detail.data?.automatic

  return (
    <div className={cn('min-w-0 space-y-3 sm:space-y-4', dirty && 'pb-20')}>
      {embedded ? null : (
        <AdminHeader
          title={tr('pe.cs.title')}
          description={tr('pe.cs.desc')}
        />
      )}

      {/* A · Main product */}
      <SectionCard
        letter="A"
        title={tr('pe.cs.product')}
        aside={
          main ? (
            <div className="flex items-center gap-3">
              {detail.data && (detail.data.items.length || detail.data.hidden?.length || detail.data.off) ? (
                <button type="button" onClick={() => setConfirmReset(true)} className="text-xs font-medium text-[var(--danger)] hover:underline">
                  {tr('pe.cs.remove')}
                </button>
              ) : null}
              <button type="button" onClick={() => selectProduct('')} className="text-xs font-medium text-[var(--brand-text)] hover:underline">
                {tr('pe.cs.change')}
              </button>
            </div>
          ) : null
        }
      >
        {!productId ? (
          <MainProductPicker onPick={selectProduct} />
        ) : detail.isLoading ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : detail.isError || !main ? (
          <QueryErrorState title={tr('pe.cs.notFound')} description={getErrorMessage(detail.error)} onRetry={() => detail.refetch()} />
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Thumb src={main.image} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{main.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--fg-muted)]">
                <span>{main.category || '—'}</span>
                {automatic && !main.category.toLowerCase().startsWith(kindLabel(automatic.kind).toLowerCase()) ? (
                  <span>· {kindLabel(automatic.kind)}</span>
                ) : null}
                <span className="tabular-nums">· {formatCurrency(main.price)}</span>
                <Availability p={main} />
              </div>
            </div>
            <div className="flex w-full shrink-0 gap-2 sm:w-auto">
              <Link to={`/product/${main.slug}`} target="_blank" className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border)] px-3 text-xs font-medium hover:border-[var(--brand)]">
                <SiteIcon name="external" size={12} /> {tr('pe.cs.view')}
              </Link>
              <Link to={`/admin/products/${main._id}/edit`} className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border)] px-3 text-xs font-medium hover:border-[var(--brand)]">
                <SiteIcon name="pencil" size={12} /> {tr('pe.cs.edit')}
              </Link>
            </div>
          </div>
        )}
      </SectionCard>

      {main && detail.data ? (
        <div className="grid min-w-0 gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {/* B · Selected recommendations */}
          <SectionCard letter="B" title={tr('pe.cs.recommendations')} aside={<span className="text-xs tabular-nums text-[var(--fg-muted)]">{rows.length}/{MAX_ITEMS}</span>}>
            {rows.length ? (
              <>
                <ol className="space-y-1.5">
                  {rows.map((r, i) => (
                    <li
                      key={r.product._id}
                      draggable
                      onDragStart={() => setDragIndex(i)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) move(dragIndex, i)
                        setDragIndex(null)
                      }}
                      onDragEnd={() => setDragIndex(null)}
                      className={cn(
                        'flex min-w-0 items-center gap-2 rounded-xl border bg-[var(--bg)] p-2 transition',
                        dragIndex === i ? 'border-[var(--brand)] opacity-60' : 'border-[var(--border)]',
                        !r.enabled && 'opacity-55'
                      )}
                    >
                      <span className="hidden cursor-grab select-none text-[var(--border)] sm:block" aria-hidden="true">⋮⋮</span>
                      <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-[var(--fg-muted)]">{i + 1}</span>
                      <Thumb src={r.product.image} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{r.product.name}</span>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--fg-muted)]">
                          <span className="truncate">{r.product.category || '—'}</span>
                          <span className="tabular-nums">{formatCurrency(r.product.price)}</span>
                          <Availability p={r.product} />
                        </span>
                      </span>
                      <label className="flex shrink-0 cursor-pointer items-center" title={r.enabled ? tr('pe.cs.shownTitle') : tr('pe.cs.offTitle')}>
                        <input
                          type="checkbox"
                          className="peer sr-only"
                          checked={r.enabled}
                          onChange={(e) => setRows((list) => list.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))}
                          aria-label={tr('pe.cs.show', { name: r.product.name })}
                        />
                        <span className="relative h-5 w-9 rounded-full bg-[var(--border)] transition peer-checked:bg-[var(--success)] after:absolute after:start-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4 rtl:peer-checked:after:-translate-x-4" />
                      </label>
                      <span className="flex shrink-0 flex-col">
                        <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={tr('pe.cs.moveUp')} className="h-5 w-7 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-30">▲</button>
                        <button type="button" onClick={() => move(i, i + 1)} disabled={i === rows.length - 1} aria-label={tr('pe.cs.moveDown')} className="h-5 w-7 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-30">▼</button>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRows((list) => list.filter((_, j) => j !== i))}
                        aria-label={tr('pe.cs.removeItem', { name: r.product.name })}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
                      >
                        <SiteIcon name="close" size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
                <label className="mt-3 flex cursor-pointer items-center gap-2 px-1 text-xs text-[var(--fg-muted)]" title={tr('pe.cs.fillTitle')}>
                  <input type="checkbox" className="accent-[var(--brand)]" checked={fill} onChange={(e) => setFill(e.target.checked)} />
                  {tr('pe.cs.alsoAuto')}
                </label>
                {visibleAutomatic.length && !full ? (
                  <SuggestionsPanel
                    items={visibleAutomatic}
                    full={full}
                    onApprove={(list) => list.forEach((p) => add(toRef(p)))}
                    onAdd={(p) => add(toRef(p))}
                    onHide={(p) => hide(toRef(p))}
                  />
                ) : null}
              </>
            ) : (
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center gap-2 px-1 text-xs text-[var(--fg-muted)]">
                  <input type="checkbox" className="accent-[var(--brand)]" checked={off} onChange={(e) => setOff(e.target.checked)} />
                  {tr('pe.cs.showNothing')}
                </label>
                {off ? (
                  <p className="rounded-xl bg-[var(--bg-muted)] px-3 py-2.5 text-xs text-[var(--fg-muted)]">
                    {tr('pe.cs.offHint')}
                  </p>
                ) : visibleAutomatic.length ? (
                  <SuggestionsPanel
                    items={visibleAutomatic}
                    full={full}
                    onApprove={(list) => list.slice(0, MAX_ITEMS).forEach((p) => add(toRef(p)))}
                    onAdd={(p) => add(toRef(p))}
                    onHide={(p) => hide(toRef(p))}
                  />
                ) : (
                  <p className="text-xs text-[var(--fg-muted)]">{tr('pe.cs.noSuggestionYet')}</p>
                )}
              </div>
            )}
            {hiddenList.length && !(off && !rows.length) ? (
              <div className="mt-3">
                <p className="mb-1.5 text-xs font-medium text-[var(--fg-muted)]">{tr('pe.cs.hiddenList')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {hiddenList.map((h) => (
                    <button
                      key={h._id}
                      type="button"
                      onClick={() => setHiddenList((list) => list.filter((x) => x._id !== h._id))}
                      title={tr('pe.cs.showAgain')}
                      className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-[11px] text-[var(--fg-muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]"
                    >
                      <span className="truncate">{h.name}</span>
                      <SiteIcon name="refresh" size={11} />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </SectionCard>

          {/* C · Add products */}
          <SectionCard letter="C" title={tr('pe.cs.addProducts')}>
            <div className="relative">
              <SiteIcon name="search" size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
              <input
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
                placeholder={tr('pe.cs.searchPh')}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] ps-9 pe-3 text-sm outline-none ring-brand"
              />
            </div>
            <div className="mt-2">
              <CategoryChips value={addCategory} onChange={setAddCategory} />
            </div>
            {addSearching ? (
              <ul className="mt-2 max-h-[30rem] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
                {addSearch.isLoading ? (
                  <li className="flex justify-center py-4"><Spinner /></li>
                ) : addSearch.data?.length ? (
                  addSearch.data.map((p) => {
                    const ref = toRef(p)
                    const self = p._id === productId
                    const added = ids.has(p._id)
                    return (
                      <li key={p._id} className={cn('flex items-center gap-2.5 px-2.5 py-2', (self || added) && 'bg-[var(--bg-muted)]/60')}>
                        <Thumb src={ref.image} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--fg-muted)]">
                            <span className="truncate">{ref.category || '—'}</span>
                            <span className="tabular-nums">{formatCurrency(p.price)}</span>
                            <Availability p={ref} />
                          </span>
                        </span>
                        {self ? (
                          <span className="shrink-0 text-[11px] text-[var(--fg-muted)]">{tr('pe.cs.thisProduct')}</span>
                        ) : added ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--success)]">
                            <SiteIcon name="check" size={12} /> {tr('pe.added')}
                          </span>
                        ) : (
                          <Button size="sm" variant="outline" className="h-8 shrink-0" disabled={full} onClick={() => add(ref)}>
                            <SiteIcon name="plus" size={13} /> {tr('pe.add')}
                          </Button>
                        )}
                      </li>
                    )
                  })
                ) : (
                  <li className="px-3 py-3 text-sm text-[var(--fg-muted)]">{tr('pe.cs.noneFound')}</li>
                )}
              </ul>
            ) : null}
          </SectionCard>
        </div>
      ) : null}

      {/* Save bar */}
      {dirty ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] lg:start-64">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--warning)]">● {tr('pe.unsaved')}</span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={resetEditor}
                disabled={save.isPending}
              >
                {tr('pe.cancel')}
              </Button>
              <Button onClick={() => save.mutate()} loading={save.isPending}>
                {tr('pe.save')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmReset}
        title={tr('pe.cs.removeTitle')}
        description={tr('pe.cs.removeDesc', { name: main?.name ?? tr('pe.cs.thisProduct') })}
        confirmLabel={tr('pe.cs.remove')}
        loading={removeSetup.isPending}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => removeSetup.mutate(productId)}
      />

      <ConfirmDialog
        open={Boolean(pendingSwitch !== null)}
        title={tr('pe.cs.discardTitle')}
        description={tr('pe.cs.discardDesc')}
        confirmLabel={tr('pe.cs.discard')}
        onClose={() => setPendingSwitch(null)}
        onConfirm={() => {
          const next = pendingSwitch ?? ''
          setPendingSwitch(null)
          resetEditor()
          setParams(next ? { product: next } : {})
          setAddQuery('')
          setAddCategory('')
        }}
      />
    </div>
  )
}
