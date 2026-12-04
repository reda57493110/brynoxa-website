import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { categoriesApi } from '@/api/categoriesApi'
import { getErrorMessage } from '@/api/client'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { Category, Product, SetupProductRef } from '@/types'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { adminShopTexts, useAdminShopTexts, useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'

const MAX_ITEMS = 12
const OBJECT_ID = /^[a-f0-9]{24}$/i

type Row = { product: SetupProductRef; enabled: boolean }

function kindLabel(kind?: string) {
  if (!kind) return ''
  const key = kind.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()) as keyof ReturnType<typeof adminShopTexts>['setupKind']
  // The accessory kind in the admin language (the shop has these names in all three)
  return adminShopTexts().setupKind[key] ?? kind
}

/** Product from a list/search result → the compact shape used on this page. */
function toRef(p: Product): SetupProductRef {
  return {
    _id: p._id,
    name: p.name,
    sku: p.sku,
    slug: p.slug,
    image: p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url || '',
    price: p.price,
    stock: p.stock,
    isActive: p.isActive,
    category: typeof p.category === 'object' && p.category ? p.category.name : '',
  }
}

function Thumb({ src, size = 'md' }: { src?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-muted)]',
        size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-16 w-16 rounded-xl' : 'h-11 w-11'
      )}
    >
      {src ? <SafeImage src={src} alt="" className="h-full w-full object-cover" /> : null}
    </span>
  )
}

function Availability({ p }: { p: SetupProductRef }) {
  const tr = useAdminT()
  if (!p.isActive) return <Badge variant="muted">{tr('pe.cs.hidden')}</Badge>
  if (p.stock <= 0) return <Badge variant="danger">{tr('pe.cs.outOfStock')}</Badge>
  if (p.stock <= 3) return <Badge variant="warning">{tr('pe.cs.left', { count: p.stock })}</Badge>
  return <span className="text-[11px] tabular-nums text-[var(--fg-muted)]">{tr('pe.cs.inStock', { count: p.stock })}</span>
}

/** Search the catalog by name, SKU or product ID, and/or list a whole category. */
function useProductSearch(query: string, category: string) {
  const q = useDeferredValue(query.trim())
  return useQuery({
    queryKey: ['admin-setup-search', q, category],
    queryFn: async () => {
      if (OBJECT_ID.test(q)) {
        try {
          return [(await adminApi.products.get(q)).data.data]
        } catch {
          return []
        }
      }
      return (
        await adminApi.products.list({
          q: q.length >= 2 ? q : undefined,
          category: category || undefined,
          limit: category ? 60 : 12,
          sort: 'name',
        })
      ).data.data
    },
    enabled: q.length >= 2 || Boolean(category),
  })
}

/** "All · Laptops · Monitors…" — pick a category to list all its products. */
function CategoryChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const tr = useAdminT()
  const cats = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => (await categoriesApi.list(true)).data.data,
    staleTime: 5 * 60_000,
  })
  const list = (cats.data as Category[] | undefined) ?? []
  if (!list.length) return null
  const chip = (active: boolean) =>
    cn(
      'h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition',
      active
        ? 'border-transparent bg-[var(--brand)] text-[var(--brand-fg)]'
        : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]'
    )
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button type="button" className={chip(!value)} onClick={() => onChange('')}>
        {tr('pe.cs.all')}
      </button>
      {list.map((c) => (
        <button key={c._id} type="button" className={chip(value === c._id)} onClick={() => onChange(value === c._id ? '' : c._id)}>
          {c.name}
        </button>
      ))}
    </div>
  )
}

function SectionCard({ letter, title, aside, children }: { letter: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:rounded-2xl sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[11px] font-bold text-[var(--brand-text)]">
          {letter}
        </span>
        <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
        {aside ? <div className="ms-auto">{aside}</div> : null}
      </div>
      {children}
    </section>
  )
}

/** Remove a product from Complete your setup: its list is cleared and it goes back to automatic suggestions. */
function useRemoveSetup(onDone?: (id: string) => void) {
  const qc = useQueryClient()
  const tr = useAdminT()
  return useMutation({
    mutationFn: (id: string) => adminApi.setup.save(id, { items: [], fillWithAutomatic: true, hidden: [], off: false }),
    onSuccess: (res, id) => {
      qc.setQueryData(['admin-setup', id], res.data.data)
      void qc.invalidateQueries({ queryKey: ['admin-setup-list'] })
      void qc.invalidateQueries({ queryKey: ['products', 'recommendations', id] })
      toast.success(tr('pe.cs.removedToast'))
      onDone?.(id)
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
}

/* ---------- A · Main product ---------- */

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
function SuggestionsPanel({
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

/** Small photos of suggestions, with a label (Your picks / Suggested) */
function SuggestionStrip({ label, tone, items }: { label: string; tone: 'manual' | 'auto'; items: { _id: string; name: string; image?: string }[] }) {
  if (!items.length) return null
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        className={cn(
          'shrink-0 rounded-full px-1.5 text-[10px] font-bold uppercase leading-4 tracking-wide',
          tone === 'manual' ? 'bg-[var(--brand)] text-[var(--brand-fg)]' : 'bg-[var(--bg-muted)] text-[var(--fg-muted)]'
        )}
      >
        {label} {items.length}
      </span>
      <span className="flex min-w-0 -space-x-1.5 overflow-hidden rtl:space-x-reverse">
        {items.slice(0, 6).map((p) => (
          <span key={p._id} title={p.name} className="h-7 w-7 shrink-0 overflow-hidden rounded-md border border-[var(--bg-elevated)] bg-[var(--bg-muted)]">
            {p.image ? <SafeImage src={p.image} alt="" className="h-full w-full object-cover" /> : null}
          </span>
        ))}
      </span>
    </span>
  )
}

/** One product of the overview: its suggestions as customers get them, manual and automatic */
function OverviewRow({ product, onPick, onRemove, set }: { product: SetupProductRef; onPick: (id: string) => void; onRemove: () => void; set: boolean }) {
  const tr = useAdminT()
  const detail = useQuery({
    queryKey: ['admin-setup', product._id],
    queryFn: async () => (await adminApi.setup.get(product._id)).data.data,
    staleTime: 60_000,
  })
  const d = detail.data
  const manual = d && !d.off ? d.items.filter((r) => r.enabled).map((r) => r.product) : []
  const autoAll = d && !d.off && (!d.items.length || d.fillWithAutomatic) ? d.automatic.items.map(toRef) : []
  const auto = autoAll.filter((a) => !manual.some((m) => m._id === a._id))
  return (
    <li className="relative">
      <button
        type="button"
        onClick={() => onPick(product._id)}
        className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[var(--border)] p-2 pe-10 text-start transition hover:border-[var(--brand)]"
      >
        <Thumb src={product.image} size="sm" />
        <span className="min-w-0 flex-1 basis-40">
          <span className="block truncate text-sm font-medium">{product.name}</span>
          <span className="block truncate text-[11px] text-[var(--fg-muted)]">{product.category || '—'} · {formatCurrency(product.price)}</span>
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {detail.isLoading ? (
            <Spinner size="sm" />
          ) : d?.off ? (
            <span className="text-[11px] font-medium text-[var(--fg-muted)]">{tr('pe.cs.showsNothing')}</span>
          ) : (
            <>
              <SuggestionStrip label={tr('pe.cs.yourPicks')} tone="manual" items={manual} />
              <SuggestionStrip label={tr('pe.cs.suggested')} tone="auto" items={auto} />
              {!manual.length && !auto.length ? <span className="text-[11px] text-[var(--fg-muted)]">{tr('pe.cs.noSuggestion')}</span> : null}
            </>
          )}
        </span>
      </button>
      {set ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={tr('pe.cs.removeFrom', { name: product.name })}
          title={tr('pe.cs.backToAuto')}
          className="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--danger)]"
        >
          <SiteIcon name="close" size={14} />
        </button>
      ) : null}
    </li>
  )
}

function MainProductPicker({ onPick }: { onPick: (id: string) => void }) {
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
    setAddCategory('')
        }}
      />
    </div>
  )
}
