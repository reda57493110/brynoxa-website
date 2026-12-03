import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { businessApi, type BusinessCustomer, type PriceTier, type PromotePayload } from '@/api/businessApi'
import { getErrorMessage } from '@/api/client'
import { Panel } from '@/components/admin/Panel'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { Textarea } from '@/components/ui/Textarea'
import { waNumber } from '@/lib/customerContact'
import { formatDate } from '@/lib/format'
import { useAdminT } from '@/store/adminLangStore'
import { toast } from '@/store/toastStore'
import type { CustomerRow } from '@/types'

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['admin-business-customers'] })
  qc.invalidateQueries({ queryKey: ['admin-customers'] })
}

/** No tier yet: approving needs one (the discount) — link to Settings → Customers & pricing */
function NoTiers() {
  const tr = useAdminT()
  return (
    <div className="rounded-xl border border-[var(--warning)] p-3 text-sm">
      <p>{tr('biz.noTiers')}</p>
      <Link to="/admin/settings?tab=customers" className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-text)] hover:underline">
        <SiteIcon name="settings" size={14} /> {tr('biz.openSettings')}
      </Link>
    </div>
  )
}

function TierPicker({ tiers, value, onChange }: { tiers: PriceTier[]; value: string; onChange: (v: string) => void }) {
  const tr = useAdminT()
  if (!tiers.length) return <NoTiers />
  return (
    <Select
      label={tr('biz.tier')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={tr('biz.chooseTier')}
      options={tiers.map((t) => ({ value: t.id, label: `${t.name} · −${t.discountPercent}%` }))}
    />
  )
}

/** Accept (tier + payment terms) or refuse (reason) one application; the customer gets an email */
function Decide({ c, tiers, mode, onClose }: { c: BusinessCustomer; tiers: PriceTier[]; mode: 'accept' | 'refuse'; onClose: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [tierId, setTierId] = useState(tiers.length === 1 ? tiers[0].id : '')
  const [paymentTerms, setPaymentTerms] = useState('')
  const [reason, setReason] = useState('')
  const name = c.company || c.name
  const run = useMutation({
    mutationFn: () =>
      adminApi.customers.reviewWholesale(
        c._id,
        mode === 'accept'
          ? { action: 'approve', tierId, paymentTerms: paymentTerms.trim() || undefined, customerType: c.requestedType ?? 'business' }
          : { action: 'reject', reason: reason.trim() }
      ),
    onSuccess: () => {
      toast.success(tr(mode === 'accept' ? 'biz.accepted' : 'biz.refused'))
      refresh(qc)
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const ready = mode === 'accept' ? Boolean(tierId) : reason.trim().length > 2
  return (
    <Modal open onClose={onClose} title={tr(mode === 'accept' ? 'biz.acceptTitle' : 'biz.refuseTitle', { name })}>
      <div className="space-y-3">
        {mode === 'accept' ? (
          <>
            <TierPicker tiers={tiers} value={tierId} onChange={setTierId} />
            <Input label={tr('biz.paymentTermsOpt')} placeholder={tr('biz.form.paymentTermsPh')} value={paymentTerms} maxLength={200} onChange={(e) => setPaymentTerms(e.target.value)} />
          </>
        ) : (
          <Textarea label={tr('biz.reason')} placeholder={tr('biz.reasonPh')} value={reason} maxLength={500} rows={3} onChange={(e) => setReason(e.target.value)} />
        )}
        <p className="text-xs text-[var(--fg-muted)]">{tr('biz.emailNote')}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tr('biz.cancel')}
          </Button>
          <Button variant={mode === 'accept' ? 'primary' : 'danger'} disabled={!ready} loading={run.isPending} onClick={() => run.mutate()}>
            {tr(mode === 'accept' ? 'biz.accept' : 'biz.refuse')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/** Admin → Business → "Applications to review": customers who asked for a business account */
export function BusinessApplications({ items, tiers }: { items: BusinessCustomer[]; tiers: PriceTier[] }) {
  const tr = useAdminT()
  const [deciding, setDeciding] = useState<{ c: BusinessCustomer; mode: 'accept' | 'refuse' } | null>(null)
  if (!items.length) return null
  return (
    <Panel title={`${tr('biz.applications')} (${items.length})`} description={tr('biz.applicationsDesc')}>
      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((c) => (
          <li key={c._id} className="flex flex-col gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.company || c.name}</p>
                <p className="text-xs text-[var(--fg-muted)]">
                  {c.contactName || c.name} · {c.requestedAt ? tr('biz.asked', { date: formatDate(c.requestedAt) }) : ''}
                </p>
              </div>
              <Badge variant="warning">{tr(c.requestedType === 'wholesale' ? 'biz.typeWholesale' : 'biz.typeBusiness')}</Badge>
            </div>
            <ul className="space-y-0.5 text-sm">
              {c.phone ? (
                <li className="flex items-center gap-2">
                  <SiteIcon name="phone" size={13} className="text-[var(--fg-muted)]" />
                  <span dir="ltr">{c.phone}</span>
                </li>
              ) : null}
              {c.email ? (
                <li className="flex min-w-0 items-center gap-2">
                  <SiteIcon name="mail" size={13} className="shrink-0 text-[var(--fg-muted)]" />
                  <span className="truncate" dir="ltr">
                    {c.email}
                  </span>
                </li>
              ) : null}
              {c.taxId ? (
                <li className="flex items-center gap-2">
                  <SiteIcon name="shield" size={13} className="text-[var(--fg-muted)]" /> ICE {c.taxId}
                </li>
              ) : null}
              {c.address ? (
                <li className="flex items-center gap-2">
                  <SiteIcon name="home" size={13} className="text-[var(--fg-muted)]" /> {c.address}
                </li>
              ) : null}
            </ul>
            {c.applicationMessage ? <p className="whitespace-pre-wrap rounded-xl bg-[var(--bg-muted)]/50 p-2.5 text-sm">{c.applicationMessage}</p> : null}
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" onClick={() => setDeciding({ c, mode: 'accept' })}>
                <SiteIcon name="check" size={14} /> {tr('biz.accept')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDeciding({ c, mode: 'refuse' })}>
                {tr('biz.refuse')}
              </Button>
              {waNumber(c.phone) ? (
                <a
                  href={`https://wa.me/${waNumber(c.phone)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-[var(--fg-muted)] hover:text-[var(--brand-text)]"
                >
                  <SiteIcon name="chat" size={14} /> {tr('biz.whatsapp')}
                </a>
              ) : null}
              <Link to={`/admin/customers/${c._id}`} className="ms-auto text-sm text-[var(--fg-muted)] hover:text-[var(--brand-text)]">
                {tr('biz.open')}
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {deciding ? <Decide c={deciding.c} tiers={tiers} mode={deciding.mode} onClose={() => setDeciding(null)} /> : null}
    </Panel>
  )
}

/**
 * "Make a business customer": the owner searches an existing customer, fills the company and
 * picks a price tier — approved at once (the customer gets the approval email).
 */
export function MakeBusinessCustomer({ tiers, onClose }: { tiers: PriceTier[]; onClose: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<CustomerRow | null>(null)
  const [form, setForm] = useState<Omit<PromotePayload, 'tierId'>>({ customerType: 'business', companyName: '' })
  const [tierId, setTierId] = useState(tiers.length === 1 ? tiers[0].id : '')
  const results = useQuery({
    queryKey: ['admin-customers', 'business-pick', q],
    queryFn: async () => (await adminApi.customers.list({ q: q.trim() || undefined, limit: 8, status: 'account' })).data.data,
    placeholderData: keepPreviousData,
    enabled: !picked,
  })
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const pick = (c: CustomerRow) => {
    setPicked(c)
    setForm((f) => ({ ...f, companyName: c.companyName || '', contactName: c.name, phone: c.phone || '' }))
  }
  const save = useMutation({
    mutationFn: () => businessApi.promote(picked!._id, { ...form, companyName: form.companyName.trim(), tierId }),
    onSuccess: () => {
      toast.success(tr('biz.promoted', { name: form.companyName.trim() }))
      refresh(qc)
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <Modal open onClose={onClose} title={tr('biz.makeBusiness')} size="lg">
      {!picked ? (
        <div className="space-y-3">
          <Input placeholder={tr('biz.findCustomer')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {results.isLoading ? (
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          ) : results.data?.length ? (
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {results.data.map((c) => {
                const already = c.customerType !== 'retail' && c.wholesaleStatus === 'approved'
                return (
                  <li key={c._id} className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.companyName || c.name}</span>
                      <span className="block truncate text-xs text-[var(--fg-muted)]">
                        {c.companyName ? `${c.name} · ` : ''}
                        {c.phone ? <span dir="ltr">{c.phone}</span> : null}
                        {c.phone && c.email ? ' · ' : ''}
                        {c.email}
                      </span>
                    </span>
                    {already ? (
                      <Badge variant="success">{tr('biz.isBusiness')}</Badge>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => pick(c)}>
                        {tr('biz.pick')}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-[var(--fg-muted)]">{tr('biz.noMatch')}</p>
          )}
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-muted)]/50 px-3 py-2 text-sm">
            <span className="min-w-0 truncate">
              <SiteIcon name="user" size={14} className="me-1.5 inline text-[var(--fg-muted)]" />
              {picked.name} {picked.email ? <span className="text-[var(--fg-muted)]">· {picked.email}</span> : null}
            </span>
            <button type="button" className="shrink-0 text-xs font-semibold text-[var(--brand-text)] hover:underline" onClick={() => setPicked(null)}>
              {tr('biz.change')}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={tr('biz.form.name')} value={form.companyName} onChange={set('companyName')} maxLength={120} required autoFocus />
            <Select
              label={tr('biz.type')}
              value={form.customerType}
              onChange={(e) => setForm((f) => ({ ...f, customerType: e.target.value as PromotePayload['customerType'] }))}
              options={[
                { value: 'business', label: tr('biz.typeBusiness') },
                { value: 'wholesale', label: tr('biz.typeWholesale') },
              ]}
            />
            <Input label={tr('biz.form.contactName')} value={form.contactName ?? ''} onChange={set('contactName')} maxLength={120} />
            <Input label={tr('biz.form.phone')} value={form.phone ?? ''} onChange={set('phone')} type="tel" dir="ltr" maxLength={40} />
            <Input label={tr('biz.form.ice')} value={form.taxId ?? ''} onChange={set('taxId')} dir="ltr" maxLength={60} />
            <Input label={tr('biz.form.address')} value={form.address ?? ''} onChange={set('address')} maxLength={300} />
          </div>
          <TierPicker tiers={tiers} value={tierId} onChange={setTierId} />
          <Input label={tr('biz.paymentTermsOpt')} placeholder={tr('biz.form.paymentTermsPh')} value={form.paymentTerms ?? ''} onChange={set('paymentTerms')} maxLength={200} />
          <p className="text-xs text-[var(--fg-muted)]">{tr('biz.emailNote')}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {tr('biz.cancel')}
            </Button>
            <Button type="submit" disabled={form.companyName.trim().length < 2 || !tierId} loading={save.isPending}>
              {tr('biz.makeBusiness')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
