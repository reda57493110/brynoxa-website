/** One campaign card of the campaigns list (results, budget, actions) — Admin → Ads & campaigns (pages/admin/Ads.tsx) */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { toast } from '@/store/toastStore'
import { formatCurrency, formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import { AD_PLATFORM_LABEL } from '@/lib/adTracking'
import type { AdCampaignRow } from '@/types/ads'
import { useAdminT } from '@/store/adminLangStore'
import { copy, linkOf } from './adsHelpers'
import { MiniResults } from './AdResultFigures'

export function CampaignCard({
  c,
  onSpend,
  onDetail,
  onEdit,
  onDelete,
}: {
  c: AdCampaignRow
  onSpend: () => void
  onDetail: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const toggle = useMutation({
    mutationFn: () => adminApi.ads.update(c._id, { isActive: !c.isActive }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ads'] })
      toast.success(c.isActive ? tr('money.ads.endedToast') : tr('money.ads.runAgainToast'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const used = c.budget ? Math.min(100, (c.spent / c.budget) * 100) : 0
  return (
    <li className={cn('min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:p-4', !c.isActive && 'opacity-75')}>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <button type="button" onClick={onDetail} className="min-w-0 text-start">
          <p className="truncate font-semibold hover:text-[var(--brand-text)]">{c.name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
            <Badge variant="brand">{AD_PLATFORM_LABEL[c.platform]}</Badge>
            <Badge variant="muted">{tr(c.kind === 'paid' ? 'money.adKind.paid' : 'money.adKind.organic')}</Badge>
            <span>
              {c.startDate ? formatDate(c.startDate) : '—'}
              {c.endDate ? ` → ${formatDate(c.endDate)}` : ''}
            </span>
          </p>
        </button>
        <Badge variant={c.isActive ? 'success' : 'muted'}>{c.isActive ? tr('money.ads.running') : tr('money.ads.ended')}</Badge>
      </div>

      <div className="mt-3">
        <MiniResults r={c} />
      </div>

      {c.budget ? (
        <div className="mt-2.5">
          <div className="flex justify-between text-[11px] text-[var(--fg-muted)]">
            <span>{tr('money.ads.budgetAmt', { amount: formatCurrency(c.budget) })}</span>
            <span className={cn((c.budgetLeft ?? 0) < 0 && 'text-[var(--danger)]')}>
              {(c.budgetLeft ?? 0) < 0 ? tr('money.ads.over', { amount: formatCurrency(-(c.budgetLeft ?? 0)) }) : tr('money.ads.left', { amount: formatCurrency(c.budgetLeft ?? 0) })}
            </span>
          </div>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <span className={cn('block h-full', used >= 100 ? 'bg-[var(--danger)]' : 'bg-[var(--brand)]')} style={{ width: `${used}%` }} />
          </span>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => copy(linkOf(c))}>
          <SiteIcon name="external" size={13} /> {tr('money.ads.copyLink')}
        </Button>
        {c.kind === 'paid' ? (
          <Button size="sm" onClick={onSpend}>
            <SiteIcon name="plus" size={13} /> {tr('money.ads.addSpending')}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onDetail}>
          {tr('money.ads.details')}
        </Button>
        <span className="ms-auto flex gap-1">
          <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
            {c.isActive ? tr('money.ads.end') : tr('money.ads.runAgain')}
          </Button>
          <button type="button" onClick={onEdit} aria-label={tr('money.ads.editAria', { name: c.name })} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)]">
            <SiteIcon name="pencil" size={14} />
          </button>
          <button type="button" onClick={onDelete} aria-label={tr('money.ads.deleteAria', { name: c.name })} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]">
            <SiteIcon name="trash" size={14} />
          </button>
        </span>
      </div>
    </li>
  )
}
