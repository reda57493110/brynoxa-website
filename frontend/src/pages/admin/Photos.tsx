import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { photosApi, type PhotoRow } from '@/api/photosApi'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { OutsidePhotosBanner } from '@/components/admin/OutsidePhotosBanner'
import { Panel } from '@/components/admin/Panel'
import { StoredPhotosBanner } from '@/components/admin/StoredPhotosBanner'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon, type SiteIconName } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { imageFit, sizedImageUrl } from '@/lib/image'
import { hasPermission } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { useAuthStore } from '@/store/authStore'
import { useAdminT } from '@/store/adminLangStore'

/** 1536 → "1.5 KB", 2_400_000 → "2.3 MB" */
function formatBytes(n: number | null | undefined) {
  if (n === null || n === undefined) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

type Filter = 'all' | 'cloudinary' | 'database' | 'outside' | 'big'
const BIG = 1024 * 1024
const PAGE = 60

const STORE_BADGE: Record<PhotoRow['store'], { variant: BadgeVariant; key: 'photos.filterCloudinary' | 'photos.filterDatabase' | 'photos.filterOutside' }> = {
  cloudinary: { variant: 'success', key: 'photos.filterCloudinary' },
  database: { variant: 'warning', key: 'photos.filterDatabase' },
  outside: { variant: 'muted', key: 'photos.filterOutside' },
}

function Tile({ icon, label, value, hint, tone }: { icon: SiteIconName; label: string; value: string | number; hint?: string; tone?: 'warning' }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:p-4">
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-xl',
          tone === 'warning' ? 'bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]' : 'bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-text)]'
        )}
      >
        <SiteIcon name={icon} size={18} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight text-[var(--fg-muted)]">{label}</span>
        <span className="block text-lg font-bold tabular-nums">{value}</span>
        {hint ? <span className="block text-[11px] text-[var(--fg-muted)]">{hint}</span> : null}
      </span>
    </div>
  )
}

/**
 * Admin → Catalog → Photos: every photo of the shop (products, categories, brands), where it is
 * kept (Cloudinary, the database, an outside link) and its real size — weight, width × height,
 * format — heaviest first. The move-to-Cloudinary boxes sit on top. Server:
 * services/photoLibrary.service.ts.
 */
export function Photos() {
  const tr = useAdminT()
  const canEdit = hasPermission(useAuthStore((s) => s.user?.role), 'products:write')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(PAGE)
  const lib = useQuery({ queryKey: ['admin-photos'], queryFn: async () => (await photosApi.library()).data.data })

  const items = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (lib.data?.items ?? []).filter(
      (p) =>
        (filter === 'all' || (filter === 'big' ? (p.bytes ?? 0) > BIG : p.store === filter)) &&
        (!s || p.ownerName.toLowerCase().includes(s))
    )
  }, [lib.data, filter, q])

  if (lib.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    )
  }
  if (lib.isError || !lib.data) return <QueryErrorState onRetry={() => lib.refetch()} />
  const { summary: s, cloudinary } = lib.data
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: tr('photos.filterAll'), count: s.all.count },
    { id: 'cloudinary', label: tr('photos.filterCloudinary'), count: s.cloudinary.count },
    { id: 'database', label: tr('photos.filterDatabase'), count: s.database.count },
    { id: 'outside', label: tr('photos.filterOutside'), count: s.outside.count },
    { id: 'big', label: tr('photos.filterBig'), count: s.big },
  ]

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader title={tr('photos.title')} description={tr('photos.desc')} />

      {canEdit ? (
        <>
          <OutsidePhotosBanner />
          <StoredPhotosBanner />
        </>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile icon="camera" label={tr('photos.total')} value={s.all.count} hint={formatBytes(s.all.bytes)} />
        <Tile icon="layers" label={tr('photos.onCloudinary')} value={s.cloudinary.count} hint={formatBytes(s.cloudinary.bytes)} />
        <Tile icon="warehouse" label={tr('photos.inDatabase')} value={s.database.count} hint={formatBytes(s.database.bytes)} tone={s.database.count ? 'warning' : undefined} />
        <Tile icon="alert" label={tr('photos.big')} value={s.big} tone={s.big ? 'warning' : undefined} />
      </div>

      <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 p-3.5 text-sm">
        <p className="font-semibold">{tr('photos.howTitle')}</p>
        <p className="text-[var(--fg-muted)]">{tr('photos.howBody')}</p>
        {!cloudinary.connected ? <p className="text-[var(--warning)]">{tr('photos.notConnected')}</p> : !cloudinary.listed ? <p className="text-[var(--warning)]">{tr('photos.notListed')}</p> : null}
        {s.database.count ? <p className="text-[var(--fg-muted)]">{tr('photos.dbHint')}</p> : null}
        {s.unused.count ? <p className="text-[var(--fg-muted)]">{tr('photos.unused', { count: s.unused.count, size: formatBytes(s.unused.bytes) })}</p> : null}
      </div>

      <Panel title={`${tr('photos.title')} (${items.length})`}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => {
                  setFilter(f.id)
                  setShown(PAGE)
                }}
                className={cn(
                  'h-8 rounded-full border px-3 text-xs font-medium transition',
                  filter === f.id
                    ? 'border-transparent bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-text)]'
                    : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                )}
              >
                {f.label} <span className="tabular-nums opacity-70">{f.count}</span>
              </button>
            ))}
          </div>
          <Input placeholder={tr('photos.search')} value={q} onChange={(e) => setQ(e.target.value)} />

          {items.length ? (
            <ul className="-mx-1 divide-y divide-[var(--border)]">
              {items.slice(0, shown).map((p, i) => (
                <li key={`${p.url}-${i}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 px-1 py-2.5 sm:grid-cols-[4rem_minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
                  <a href={p.url.startsWith('/') ? p.url : p.url} target="_blank" rel="noreferrer" title={tr('photos.open')} className={cn('block size-14 overflow-hidden rounded-lg sm:size-16', imageFit(p.url) === 'contain' ? 'bg-white' : 'bg-[var(--bg-muted)]')}>
                    <SafeImage src={sizedImageUrl(p.url, 160)} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn('h-full w-full', imageFit(p.url) === 'contain' ? 'object-contain p-1' : 'object-cover')} />
                  </a>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {p.kind === 'product' ? (
                        <Link to={`/admin/products/${p.ownerId}/edit`} className="hover:text-[var(--brand-text)]">
                          {p.ownerName}
                        </Link>
                      ) : (
                        p.ownerName
                      )}
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                      {tr(p.kind === 'product' ? 'photos.product' : p.kind === 'category' ? 'photos.category' : 'photos.brand')}
                      {p.kind === 'product' && p.primary ? ` · ${tr('photos.main')}` : ''}
                      <span className="sm:hidden">
                        <Badge variant={STORE_BADGE[p.store].variant}>{tr(STORE_BADGE[p.store].key)}</Badge>
                      </span>
                      <span className="tabular-nums sm:hidden">
                        {p.bytes !== null ? formatBytes(p.bytes) : ''}
                        {p.width && p.height ? ` · ${p.width}×${p.height}` : ''}
                      </span>
                    </p>
                  </div>
                  <div className="hidden sm:block">
                    <Badge variant={STORE_BADGE[p.store].variant}>{tr(STORE_BADGE[p.store].key)}</Badge>
                  </div>
                  <div className="hidden text-sm sm:block">
                    <p className={cn('font-semibold tabular-nums', (p.bytes ?? 0) > BIG && 'text-[var(--warning)]')}>{p.bytes !== null ? formatBytes(p.bytes) : tr('photos.unknown')}</p>
                    <p className="text-xs tabular-nums text-[var(--fg-muted)]">
                      {p.width && p.height ? `${p.width} × ${p.height}` : ''}
                      {p.format ? ` · ${p.format.toUpperCase()}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-[var(--fg-muted)]">{tr('photos.none')}</p>
          )}
          {items.length > shown ? (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                {tr('photos.more', { count: Math.min(PAGE, items.length - shown) })}
              </Button>
            </div>
          ) : null}
        </div>
      </Panel>
    </div>
  )
}
