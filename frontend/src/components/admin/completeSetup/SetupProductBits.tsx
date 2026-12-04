/** Small pieces of the "Complete your setup" editor (pages/admin/CompleteSetupAdmin.tsx): product photo, stock badge, lettered section card. */
import { Badge } from '@/components/ui/Badge'
import { SafeImage } from '@/components/ui/SafeImage'
import { cn } from '@/lib/cn'
import type { SetupProductRef } from '@/types'
import { useAdminT } from '@/store/adminLangStore'

export function Thumb({ src, size = 'md' }: { src?: string; size?: 'sm' | 'md' | 'lg' }) {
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

export function Availability({ p }: { p: SetupProductRef }) {
  const tr = useAdminT()
  if (!p.isActive) return <Badge variant="muted">{tr('pe.cs.hidden')}</Badge>
  if (p.stock <= 0) return <Badge variant="danger">{tr('pe.cs.outOfStock')}</Badge>
  if (p.stock <= 3) return <Badge variant="warning">{tr('pe.cs.left', { count: p.stock })}</Badge>
  return <span className="text-[11px] tabular-nums text-[var(--fg-muted)]">{tr('pe.cs.inStock', { count: p.stock })}</span>
}

export function SectionCard({ letter, title, aside, children }: { letter: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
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
