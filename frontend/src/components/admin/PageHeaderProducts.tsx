import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { formatCurrency } from '@/lib/format'
import { optimizedImageUrl } from '@/lib/image'
import { useAdminT } from '@/store/adminLangStore'
import type { Product } from '@/types'

function primaryImage(p: Product) {
  return p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url
}

export function Thumb({ product }: { product?: Product | null }) {
  const img = product ? primaryImage(product) : undefined
  return (
    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-muted)]">
      {img ? (
        <SafeImage src={optimizedImageUrl(img, 240)} alt="" className="h-full w-full object-cover" />
      ) : (
        <SiteIcon name="layers" size={18} className="text-[var(--fg-muted)]" />
      )}
    </div>
  )
}

/** Search box listing products to pick one (home sections, Similar products, newsletter…) */
export function ProductSearch({
  currentId,
  chosenIds = [],
  actionLabel,
  saving,
  onSelect,
}: {
  currentId: string
  /** Already picked (shown as added, not selectable) */
  chosenIds?: string[]
  actionLabel?: string
  saving: boolean
  onSelect: (id: string) => void
}) {
  const tr = useAdminT()
  const [q, setQ] = useState('')
  const results = useQuery({
    queryKey: ['admin-products', 'hero-picker', q],
    queryFn: async () =>
      (await adminApi.products.list({ q: q.trim() || undefined, isActive: true, limit: 8 })).data.data,
    placeholderData: keepPreviousData,
  })

  return (
    <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
      <Input
        placeholder={tr('products.search.placeholder')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />
      {results.isPending ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : results.data?.length ? (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {results.data.map((p) => {
            const selected = p._id === currentId || chosenIds.includes(p._id)
            return (
              <li
                key={p._id}
                className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5"
              >
                <Thumb product={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-[var(--fg-muted)] tabular-nums">
                    {formatCurrency(p.price)} · {p.stock > 0 ? tr('products.search.inStock', { count: p.stock }) : tr('products.outOfStock')}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={selected ? 'ghost' : 'primary'}
                  disabled={selected || saving}
                  onClick={() => onSelect(p._id)}
                >
                  {selected ? (chosenIds.includes(p._id) ? tr('products.search.added') : tr('products.search.current')) : (actionLabel ?? tr('products.search.useThis'))}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="py-2 text-sm text-[var(--fg-muted)]">{tr('products.search.noMatch', { q })}</p>
      )}
    </div>
  )
}
