import { useRef, useState, type KeyboardEvent } from 'react'
import { customerLabel, shownEmail } from '@/lib/orderOrigin'
import { RecordDepositDialog } from '@/components/admin/RecordDepositDialog'
import { PasswordLinkDialog } from '@/components/admin/customers/PasswordLinkDialog'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { DeleteWithReason } from '@/components/admin/DeleteWithReason'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { CalculationNote, PeriodFilter, StatusBadge, TypeBadge } from '@/components/admin/customers/shared'
import { SEGMENT_LABELS, type Period } from '@/components/admin/customers/utils'
import { ProfileOverview } from '@/components/admin/customers/ProfileOverview'
import { ProfileOrders } from '@/components/admin/customers/ProfileOrders'
import { ProfileProfitability } from '@/components/admin/customers/ProfileProfitability'
import { ProfilePayments } from '@/components/admin/customers/ProfilePayments'
import { ProfileActivity } from '@/components/admin/customers/ProfileActivity'
import { toast } from '@/store/toastStore'
import { useAuthStore } from '@/store/authStore'
import { hasPermission } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { at } from '@/i18n/admin'
import type { CustomerProfile as Profile, CustomerUpdatePayload, WholesaleReviewPayload } from '@/types'

const TABS = [
  { id: 'overview', get label() { return at('ppl.tab.overview') } },
  { id: 'orders', get label() { return at('ppl.tab.orders') } },
  { id: 'profit', get label() { return at('ppl.tab.profit') } },
  { id: 'payments', get label() { return at('ppl.tab.payments') } },
  { id: 'activity', get label() { return at('ppl.tab.activity') } },
] as const
type TabId = (typeof TABS)[number]['id']

export function CustomerProfile() {
  const tr = useAdminT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const period: Period = { from: params.get('from') || '', to: params.get('to') || '' }
  const tabParam = params.get('tab') as TabId | null
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'overview'
  const [confirm, setConfirm] = useState<null | 'toggle' | 'delete'>(null)
  const [recording, setRecording] = useState(false)
  const [passwordLink, setPasswordLink] = useState(false)
  // Order / support staff can look at customers; only some roles may change them
  const role = useAuthStore((s) => s.user?.role)
  const canEdit = hasPermission(role, 'customers:write')
  const canEmail = hasPermission(role, 'messages')
  const canRecordDeposit = hasPermission(role, 'orders:write')
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const setParam = (patch: Record<string, string | undefined>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
        return next
      },
      { replace: true }
    )

  const queryKey = ['admin-customer', id, { from: period.from, to: period.to }]
  const profile = useQuery({
    queryKey,
    queryFn: async () =>
      (
        await adminApi.customers.profile(id, {
          from: period.from || undefined,
          to: period.to || undefined,
        })
      ).data.data,
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
  })

  const afterChange = (data?: Profile) => {
    if (data) qc.setQueryData(queryKey, data)
    qc.invalidateQueries({ queryKey: ['admin-customer', id] })
    qc.invalidateQueries({ queryKey: ['admin-customers'] })
    qc.invalidateQueries({ queryKey: ['admin-customer-summary'] })
  }

  const updateMut = useMutation({
    mutationFn: async (payload: CustomerUpdatePayload) => (await adminApi.customers.update(id, payload)).data.data,
    onSuccess: (data) => afterChange(data),
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const reviewMut = useMutation({
    mutationFn: async (payload: WholesaleReviewPayload) =>
      (await adminApi.customers.reviewWholesale(id, payload)).data.data,
    onSuccess: (data) => afterChange(data),
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const toggleMut = useMutation({
    mutationFn: async (isActive: boolean) => (await adminApi.customers.setActive(id, isActive)).data.data,
    onSuccess: (data, isActive) => {
      afterChange(data)
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      toast.success(isActive ? tr('cust.enabled') : tr('cust.disabled'))
      setConfirm(null)
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const removeMut = useMutation({
    mutationFn: (reason: string) => adminApi.customers.remove(id, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-customers'] })
      qc.invalidateQueries({ queryKey: ['admin-customer-summary'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      qc.removeQueries({ queryKey: ['admin-customer', id] })
      toast.success(tr('ppl.deleted'))
      navigate('/admin/customers')
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const save = async (payload: CustomerUpdatePayload, msg: string) => {
    try {
      await updateMut.mutateAsync(payload)
      toast.success(msg)
      return true
    } catch {
      return false
    }
  }

  const review = async (payload: WholesaleReviewPayload, msg: string) => {
    try {
      await reviewMut.mutateAsync(payload)
      toast.success(msg)
      return true
    } catch {
      return false
    }
  }

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1
    if (e.key === 'ArrowRight') next = (index + 1) % TABS.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = TABS.length - 1
    if (next < 0) return
    e.preventDefault()
    setParam({ tab: TABS[next].id === 'overview' ? undefined : TABS[next].id })
    tabRefs.current[next]?.focus()
  }

  const backLink = (
    <Link to="/admin/customers" className="inline-flex items-center gap-1 text-sm text-[var(--fg-muted)] hover:text-[var(--fg)]">
      <SiteIcon name="arrow-left" size={14} /> {tr('cust.title')}
    </Link>
  )

  if (profile.isPending && !profile.data) {
    return (
      <div className="space-y-4">
        {backLink}
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      </div>
    )
  }
  if (profile.isError || !profile.data) {
    return (
      <div className="space-y-4">
        {backLink}
        <QueryErrorState title={tr('ppl.loadError')} onRetry={() => profile.refetch()} />
      </div>
    )
  }

  const data = profile.data
  const c = data.customer
  const hasPeriod = Boolean(period.from || period.to) && Boolean(data.period)
  const metrics = hasPeriod && data.period ? data.period : data.lifetime
  const lifetimeForHints = hasPeriod ? data.lifetime : null
  const busy = updateMut.isPending || reviewMut.isPending

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {backLink}

      {/* Header */}
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-tight break-words sm:text-2xl">{customerLabel(c)}</h1>
          <p className="mt-0.5 text-sm break-all text-[var(--fg-muted)]">
            {c.customerId}{shownEmail(c.email) ? ` · ${shownEmail(c.email)}` : ''}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <TypeBadge type={c.customerType} tierName={c.tier?.name} />
            <StatusBadge status={c.status} />
            {c.isGuest ? <Badge variant="muted">{tr('cust.guest')}</Badge> : null}
            {c.segments.map((s) => (
              <Badge key={s} variant="default">
                {SEGMENT_LABELS[s] ?? s}
              </Badge>
            ))}
          </div>
          {c.inactive ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-3 py-1.5 text-xs text-[var(--warning)]">
              <SiteIcon name="alert" size={14} /> {tr('ppl.inactiveFor', { days: c.daysInactive, limit: c.inactiveDays })}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {canEmail && shownEmail(c.email) ? (
          <Link
            to={`/admin/emails?to=${encodeURIComponent(c.email)}`}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border)] px-3 text-sm hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
          >
            <SiteIcon name="mail" size={14} /> {tr('ppl.emailCustomer')}
          </Link>
          ) : null}
          {canRecordDeposit ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setRecording(true)}>
                <SiteIcon name="banknote" size={14} /> {tr('ppl.recordDeposit')}
              </Button>
              <RecordDepositDialog open={recording} onClose={() => setRecording(false)} customer={{ id, name: c.name, email: c.email }} />
            </>
          ) : null}
          {canEdit ? (
            <>
              {c.isActive && shownEmail(c.email) ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => setPasswordLink(true)}>
                    <SiteIcon name="shield" size={14} /> {tr('ppl.resetLink')}
                  </Button>
                  <PasswordLinkDialog
                    open={passwordLink}
                    onClose={() => setPasswordLink(false)}
                    customer={{ id, name: c.name, phone: c.phone }}
                  />
                </>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setConfirm('toggle')}>
                {c.isActive ? tr('cust.disable') : tr('cust.enable')}
              </Button>
              <Button size="sm" variant="outline" className="text-[var(--danger)]" onClick={() => setConfirm('delete')}>
                <SiteIcon name="trash" size={14} /> {tr('ppl.delete')}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <PeriodFilter value={period} onChange={(p) => setParam({ from: p.from || undefined, to: p.to || undefined })} />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={tr('ppl.sectionsAria')}
        className="-mx-3 flex gap-1 overflow-x-auto border-b border-[var(--border)] px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`customer-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`customer-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onKeyDown={(e) => onTabKey(e, i)}
            onClick={() => setParam({ tab: t.id === 'overview' ? undefined : t.id })}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition ring-brand',
              tab === t.id
                ? 'border-[var(--brand)] font-medium text-[var(--brand-text)]'
                : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`customer-panel-${tab}`}
        aria-labelledby={`customer-tab-${tab}`}
        tabIndex={0}
        className="min-w-0 outline-none"
      >
        {tab === 'overview' ? <ProfileOverview profile={data} save={save} review={review} busy={busy} canEdit={canEdit} /> : null}
        {tab === 'orders' ? (
          <ProfileOrders profile={data} metrics={metrics} lifetime={lifetimeForHints} />
        ) : null}
        {tab === 'profit' ? (
          <ProfileProfitability metrics={metrics} lifetime={data.lifetime} />
        ) : null}
        {tab === 'payments' ? (
          <ProfilePayments profile={data} metrics={metrics} lifetime={lifetimeForHints} />
        ) : null}
        {tab === 'activity' ? <ProfileActivity profile={data} /> : null}
      </div>

      {tab !== 'overview' && tab !== 'activity' ? <CalculationNote /> : null}

      <ConfirmDialog
        open={confirm === 'toggle'}
        title={c.isActive ? tr('cust.disableTitle') : tr('cust.enableTitle')}
        description={
          c.isActive
            ? tr('cust.disableDesc', { name: c.name })
            : tr('cust.enableDesc', { name: c.name })
        }
        confirmLabel={c.isActive ? tr('cust.disable') : tr('cust.enable')}
        loading={toggleMut.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => toggleMut.mutate(!c.isActive)}
      />
      <DeleteWithReason
        open={confirm === 'delete'}
        title={tr('ppl.deleteTitle')}
        description={tr('ppl.deleteDesc', { name: c.name })}
        confirmLabel={tr('ppl.deleteAccount')}
        loading={removeMut.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={(reason) => removeMut.mutate(reason)}
      />
    </div>
  )
}
