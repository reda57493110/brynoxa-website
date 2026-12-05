import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Spinner } from '@/components/ui/Spinner'
import { Modal } from '@/components/ui/Modal'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { Figure, MiniResults } from '@/components/admin/ads/AdResultFigures'
import { roasTone } from '@/components/admin/ads/adsHelpers'
import { CampaignForm } from '@/components/admin/ads/CampaignForm'
import { SpendForm } from '@/components/admin/ads/SpendForm'
import { CampaignDetail } from '@/components/admin/ads/CampaignDetail'
import { CampaignCard } from '@/components/admin/ads/CampaignCard'
import { toast } from '@/store/toastStore'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/cn'
import { hasPermission } from '@/lib/permissions'
import { useAuthStore } from '@/store/authStore'
import { AD_PLATFORM_LABEL, roasLabel, type AdPlatform } from '@/lib/adTracking'
import type { AdCampaign, AdRange } from '@/types/ads'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const RANGES: { value: AdRange; label: string }[] = [
  { value: 7, get label() { return at('money.ads.r7') } },
  { value: 30, get label() { return at('money.ads.r30') } },
  { value: 90, get label() { return at('money.ads.r90') } },
  { value: 365, get label() { return at('money.ads.r365') } },
  { value: 0, get label() { return at('money.ads.r0') } },
]

/** Admin → Ads & social media: campaigns, what they cost and the orders they bring */
export function Ads() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [days, setDays] = useState<AdRange>(30)
  const [platform, setPlatform] = useState<AdPlatform | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdCampaign | null>(null)
  const [spendFor, setSpendFor] = useState<AdCampaign | null>(null)
  const [detailOf, setDetailOf] = useState<AdCampaign | null>(null)
  const [deleting, setDeleting] = useState<AdCampaign | null>(null)

  const overview = useQuery({
    queryKey: ['admin-ads', days],
    queryFn: async () => (await adminApi.ads.overview(days)).data.data,
  })

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.ads.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ads'] })
      setDeleting(null)
      toast.success(tr('money.ads.deleted'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const data = overview.data
  const role = useAuthStore((st) => st.user?.role)
  const canSettings = hasPermission(role, 'settings')
  const adminSettings = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await adminApi.settings.get()).data.data,
    enabled: canSettings,
  })
  const pixelsSet = Boolean(adminSettings.data?.tracking?.metaPixelId || adminSettings.data?.tracking?.tiktokPixelId) || !adminSettings.data
  const t = data?.totals
  const campaigns = (data?.campaigns ?? []).filter((c) => platform === 'all' || c.platform === platform)

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader
        title={tr('money.ads.title')}
        description={tr('money.ads.desc')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label={tr('money.period')}
              value={String(days)}
              onChange={(e) => setDays(Number(e.target.value) as AdRange)}
              options={RANGES.map((r) => ({ value: String(r.value), label: r.label }))}
            />
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <SiteIcon name="plus" size={14} /> {tr('money.ads.new')}
            </Button>
          </div>
        }
      />

      {overview.isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : overview.isError || !data || !t ? (
        <QueryErrorState onRetry={() => overview.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
            <Figure label={tr('money.ads.fSpent')} value={formatCurrency(t.spent)} hint={data.otherSpent ? tr('money.ads.inclOther', { amount: formatCurrency(data.otherSpent) }) : tr('money.ads.runningAll', { active: t.active, total: t.campaigns })} />
            <Figure label={tr('money.ads.fOrders')} value={String(t.orders)} hint={tr('money.ads.fOrdersHint')} />
            <Figure label={tr('money.ads.fRevenue')} value={formatCurrency(t.revenue)} />
            <Figure label={tr('money.ads.fCpo')} value={t.costPerOrder === null ? '—' : formatCurrency(t.costPerOrder)} hint={tr('money.ads.fCpoHint')} />
            <div className="col-span-2 lg:col-span-1">
              <Figure label={tr('money.ads.fFor1')} value={roasLabel(t.roas)} hint={tr('money.ads.fFor1Hint')} tone={roasTone(t)} />
            </div>
          </div>

          {canSettings && !pixelsSet ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-[var(--border)] px-3 py-2.5 text-xs text-[var(--fg-muted)]">
              <SiteIcon name="alert" size={14} className="text-[var(--warning)]" />
              {tr('money.ads.pixels')}
              <Link to="/admin/settings?tab=tracking" className="font-semibold text-[var(--brand-text)] hover:underline">
                {tr('money.ads.addPixels')}
              </Link>
            </p>
          ) : null}

          {data.platforms.length ? (
            <Panel title={tr('money.ads.byPlatform')} description={tr('money.ads.byPlatformDesc')} compact>
              <ul className="divide-y divide-[var(--border)]">
                {data.platforms.map((p) => (
                  <li key={p.platform} className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
                    <button
                      type="button"
                      onClick={() => setPlatform(platform === p.platform ? 'all' : p.platform)}
                      className={cn('flex w-40 shrink-0 items-center gap-2 text-start text-sm font-semibold', platform === p.platform && 'text-[var(--brand-text)]')}
                    >
                      {AD_PLATFORM_LABEL[p.platform]}
                      <span className="text-[11px] font-normal text-[var(--fg-muted)]">
                        {tr(p.campaigns === 1 ? 'money.ads.campaigns.one' : 'money.ads.campaigns.many', { count: p.campaigns })}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <MiniResults r={p} />
                    </div>
                  </li>
                ))}
              </ul>
              {data.otherLinks.orders ? (
                <p className="mt-3 text-[11px] text-[var(--fg-muted)]">
                  {tr(data.otherLinks.orders === 1 ? 'money.ads.otherLinks.one' : 'money.ads.otherLinks.many', { count: data.otherLinks.orders, amount: formatCurrency(data.otherLinks.revenue) })}
                </p>
              ) : null}
            </Panel>
          ) : null}

          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {tr('money.ads.campaignsTitle')} {platform === 'all' ? '' : `· ${AD_PLATFORM_LABEL[platform]}`}
              </h2>
              {platform !== 'all' ? (
                <button type="button" onClick={() => setPlatform('all')} className="text-xs font-semibold text-[var(--brand-text)] hover:underline">
                  {tr('money.ads.showAll')}
                </button>
              ) : null}
            </div>
            {campaigns.length ? (
              <ul className="grid gap-2.5 xl:grid-cols-2">
                {campaigns.map((c) => (
                  <CampaignCard
                    key={c._id}
                    c={c}
                    onSpend={() => setSpendFor(c)}
                    onDetail={() => setDetailOf(c)}
                    onEdit={() => {
                      setEditing(c)
                      setFormOpen(true)
                    }}
                    onDelete={() => setDeleting(c)}
                  />
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-8 text-sm">
                <p className="text-center font-semibold">{tr('money.ads.how')}</p>
                <ol className="mx-auto mt-3 max-w-md list-decimal space-y-1.5 ps-5 text-[var(--fg-muted)]">
                  <li>{tr('money.ads.step1')}</li>
                  <li>{tr('money.ads.step2')}</li>
                  <li>{tr('money.ads.step3')}</li>
                  <li>{tr('money.ads.step4')}</li>
                </ol>
                <div className="mt-4 flex justify-center">
                  <Button
                    onClick={() => {
                      setEditing(null)
                      setFormOpen(true)
                    }}
                  >
                    <SiteIcon name="plus" size={14} /> {tr('money.ads.first')}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? tr('money.ads.editTitle', { name: editing.name }) : tr('money.ads.new')}>
        {formOpen ? <CampaignForm key={editing?._id ?? 'new'} editing={editing} onClose={() => setFormOpen(false)} /> : null}
      </Modal>
      <Modal open={Boolean(spendFor)} onClose={() => setSpendFor(null)} title={spendFor ? tr('money.ads.spendTitle', { name: spendFor.name }) : ''} size="sm">
        {spendFor ? <SpendForm campaign={spendFor} onClose={() => setSpendFor(null)} /> : null}
      </Modal>
      <Modal open={Boolean(detailOf)} onClose={() => setDetailOf(null)} title={detailOf?.name ?? ''} size="lg">
        {detailOf ? <CampaignDetail id={detailOf._id} /> : null}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={tr('money.ads.delTitle')}
        description={tr('money.ads.delDesc')}
        confirmLabel={tr('money.delete')}
        loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting._id)}
      />
    </div>
  )
}
