/** Details window of an ad campaign (link, spending, orders) — Admin → Ads & campaigns (pages/admin/Ads.tsx) */
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { Badge } from '@/components/ui/Badge'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { toast } from '@/store/toastStore'
import { formatCurrency, formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import { orderStatusLabel } from '@/lib/orderStatus'
import { useAdminT } from '@/store/adminLangStore'
import { copy, linkOf } from './adsHelpers'

/** A campaign: its link, everything spent and the orders it brought */
export function CampaignDetail({ id }: { id: string }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const detail = useQuery({
    queryKey: ['admin-ads', 'detail', id],
    queryFn: async () => (await adminApi.ads.get(id)).data.data,
  })
  const removeSpend = useMutation({
    mutationFn: (spendId: string) => adminApi.ads.removeSpend(id, spendId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ads'] })
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      toast.success(tr('money.ads.spendRemoved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  if (detail.isLoading) return <div className="flex justify-center py-8"><Spinner /></div>
  if (detail.isError || !detail.data) return <QueryErrorState onRetry={() => detail.refetch()} />
  const { campaign, spends, orders } = detail.data
  const link = linkOf(campaign)
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-medium text-[var(--fg-muted)]">{tr('money.ads.link')}</p>
        <div className="flex min-w-0 items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--bg-muted)] px-2.5 py-2 text-xs" title={link}>
            {link}
          </code>
          <Button size="sm" variant="outline" onClick={() => copy(link)}>
            {tr('money.ads.copy')}
          </Button>
        </div>
      </div>
      {campaign.notes ? <p className="whitespace-pre-line text-sm text-[var(--fg-muted)]">{campaign.notes}</p> : null}
      <div>
        <p className="mb-1.5 text-xs font-medium text-[var(--fg-muted)]">{tr('money.ads.spending', { count: spends.length })}</p>
        {spends.length ? (
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {spends.map((s) => (
              <li key={s._id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-24 shrink-0 text-[var(--fg-muted)]">{formatDate(s.day)}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--fg-muted)]">{s.note}</span>
                <span className="font-semibold tabular-nums">{formatCurrency(s.amount)}</span>
                <button
                  type="button"
                  onClick={() => removeSpend.mutate(s._id)}
                  disabled={removeSpend.isPending}
                  aria-label={tr('money.ads.removeAria', { amount: formatCurrency(s.amount), date: formatDate(s.day) })}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
                >
                  <SiteIcon name="trash" size={13} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[var(--fg-muted)]">{campaign.kind === 'organic' ? tr('money.ads.free') : tr('money.ads.nothing')}</p>
        )}
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-[var(--fg-muted)]">{tr('money.ads.latest', { count: orders.length })}</p>
        {orders.length ? (
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {orders.map((o) => (
              <li key={o._id}>
                <Link to={`/admin/orders/${o._id}`} className={cn('flex items-center gap-3 px-3 py-2 text-sm hover:bg-[var(--bg-muted)]', !o.counted && 'opacity-60')}>
                  <span className="min-w-0 flex-1 truncate font-medium">{o.orderNumber}</span>
                  <span className="hidden text-xs text-[var(--fg-muted)] sm:inline">{formatDate(o.createdAt)}</span>
                  <Badge variant={o.counted ? 'muted' : 'danger'}>{orderStatusLabel(o.status)}</Badge>
                  <span className="font-semibold tabular-nums">{formatCurrency(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[var(--fg-muted)]">{tr('money.ads.noOrder')}</p>
        )}
      </div>
    </div>
  )
}
