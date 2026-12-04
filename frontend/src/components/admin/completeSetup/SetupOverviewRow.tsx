/** One product of the "Complete your setup" overview list (MainProductPicker, pages/admin/CompleteSetupAdmin.tsx) with its suggestion photos. */
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { SetupProductRef } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { Thumb } from './SetupProductBits'
import { toRef } from './setupProduct'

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
export function OverviewRow({ product, onPick, onRemove, set }: { product: SetupProductRef; onPick: (id: string) => void; onRemove: () => void; set: boolean }) {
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
