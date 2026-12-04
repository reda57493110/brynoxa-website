import { useEffect, useState } from 'react'
import { shownEmail } from '@/lib/orderOrigin'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate, formatDateTime } from '@/lib/format'
import type {
  BillingAddress,
  BusinessInfo,
  CustomerProfile,
  CustomerType,
  CustomerUpdatePayload,
  WholesaleReviewPayload,
} from '@/types'
import { KV, Section, StatusBadge, WholesaleStatusBadge } from './shared'
import { TYPE_LABELS } from './utils'
import { useAdminT } from '@/store/adminLangStore'
import { at } from '@/i18n/admin'

type Save = (payload: CustomerUpdatePayload, successMsg: string) => Promise<boolean>
type Review = (payload: WholesaleReviewPayload, successMsg: string) => Promise<boolean>

const BILLING_FIELDS: { key: keyof BillingAddress; label: string }[] = [
  { key: 'fullName', get label() { return at('ppl.ov.fullName') } },
  { key: 'line1', get label() { return at('ppl.ov.line1') } },
  { key: 'line2', get label() { return at('ppl.ov.line2') } },
  { key: 'city', get label() { return at('ppl.ov.city') } },
  { key: 'state', get label() { return at('ppl.ov.region') } },
  { key: 'postalCode', get label() { return at('ppl.ov.postalCode') } },
  { key: 'country', get label() { return at('ppl.ov.country') } },
  { key: 'phone', get label() { return at('ppl.col.phone') } },
]

const BUSINESS_FIELDS: { key: keyof BusinessInfo; label: string }[] = [
  { key: 'companyName', get label() { return at('ppl.ov.company') } },
  { key: 'contactName', get label() { return at('ppl.ov.contact') } },
  { key: 'email', get label() { return at('ppl.ov.bizEmail') } },
  { key: 'phone', get label() { return at('ppl.ov.bizPhone') } },
  { key: 'address', get label() { return at('ppl.ov.address') } },
  { key: 'taxId', get label() { return at('ppl.ov.taxId') } },
]

function billingText(b?: BillingAddress) {
  if (!b) return ''
  return [b.fullName, b.line1, b.line2, [b.postalCode, b.city].filter(Boolean).join(' '), b.state, b.country, b.phone]
    .filter(Boolean)
    .join(', ')
}

/* ---------- Personal info ---------- */

function PersonalCard({ profile, save, busy, canEdit }: { profile: CustomerProfile; save: Save; busy: boolean; canEdit: boolean }) {
  const tr = useAdminT()
  const c = profile.customer
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(c.name)
  const [phone, setPhone] = useState(c.phone || '')
  const [billing, setBilling] = useState<BillingAddress>(c.billingAddress || {})

  const reset = () => {
    setName(c.name)
    setPhone(c.phone || '')
    setBilling(c.billingAddress || {})
  }

  const submit = async () => {
    const hasBilling = Object.values(billing).some((v) => v && String(v).trim())
    const ok = await save(
      { name: name.trim(), phone: phone.trim(), billingAddress: hasBilling ? billing : null },
      tr('ppl.ov.detailsSaved')
    )
    if (ok) setEditing(false)
  }

  return (
    <Section
      title={tr('ppl.ov.personal')}
      actions={
        editing || !canEdit ? null : (
          <Button size="sm" variant="outline" onClick={() => { reset(); setEditing(true) }}>
            {tr('ppl.edit')}
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <Input label={tr('ppl.col.name')} value={name} required maxLength={80} onChange={(e) => setName(e.target.value)} />
          <Input label={tr('ppl.col.phone')} value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} />
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-medium">{tr('ppl.ov.billing')}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {BILLING_FIELDS.map((f) => (
                <Input
                  key={f.key}
                  label={f.label}
                  value={billing[f.key] || ''}
                  onChange={(e) => setBilling((b) => ({ ...b, [f.key]: e.target.value }))}
                />
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy} disabled={!name.trim()}>
              {tr('ppl.save')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {tr('ppl.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="divide-y divide-[var(--border)]">
          <KV label={tr('ppl.col.name')}>{c.name}</KV>
          <KV label={tr('ppl.col.email')}>
            <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
              <span className="break-all">{shownEmail(c.email)}</span>
              <Badge variant={c.emailVerified === false ? 'warning' : 'success'}>
                {c.emailVerified === false ? tr('cust.st.unverified') : tr('ppl.ov.verified')}
              </Badge>
            </span>
          </KV>
          <KV label={tr('ppl.col.phone')}>{c.phone || '—'}</KV>
          <KV label={tr('ppl.col.registered')}>{formatDate(c.createdAt)}</KV>
          <KV label={tr('ppl.col.status')}>
            <StatusBadge status={c.status} />
          </KV>
          <KV label={tr('ppl.ov.billing')}>{billingText(c.billingAddress) || '—'}</KV>
          <div className="py-2 text-sm">
            <p className="text-[var(--fg-muted)]">{tr('ppl.ov.deliveryAddresses')}</p>
            {c.addresses?.length ? (
              <ul className="mt-2 space-y-2">
                {c.addresses.map((a, i) => (
                  <li key={a._id || i} className="rounded-xl bg-[var(--bg-muted)] px-3 py-2 text-xs leading-relaxed">
                    <span className="font-medium">{a.label || tr('ppl.ov.address')}</span>
                    {a.isDefault ? <Badge variant="brand" className="ms-2">{tr('ppl.ov.default')}</Badge> : null}
                    <br />
                    {[a.fullName, a.line1, a.line2, a.city, a.state, a.postalCode, a.country, a.phone]
                      .filter(Boolean)
                      .join(', ')}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1">{tr('ppl.ov.noAddresses')}</p>
            )}
          </div>
        </dl>
      )}
    </Section>
  )
}

/* ---------- Notes ---------- */

function NotesCard({ profile, save, busy, canEdit }: { profile: CustomerProfile; save: Save; busy: boolean; canEdit: boolean }) {
  const tr = useAdminT()
  const [notes, setNotes] = useState(profile.customer.adminNotes || '')
  useEffect(() => setNotes(profile.customer.adminNotes || ''), [profile.customer.adminNotes])
  const dirty = notes !== (profile.customer.adminNotes || '')
  return (
    <Section title={tr('ppl.ov.notes')}>
      {!canEdit ? (
        <p className="whitespace-pre-wrap text-sm">{profile.customer.adminNotes || <span className="text-[var(--fg-muted)]">{tr('ppl.ov.noNotes')}</span>}</p>
      ) : (
      <>
      <Textarea
        aria-label={tr('ppl.ov.notes')}
        placeholder={tr('ppl.ov.notesPh')}
        maxLength={4000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="mt-3">
        <Button size="sm" loading={busy} disabled={!dirty} onClick={() => void save({ adminNotes: notes }, tr('ppl.ov.notesSaved'))}>
          {tr('ppl.ov.saveNotes')}
        </Button>
      </div>
      </>
      )}
    </Section>
  )
}

/* ---------- Customer type ---------- */

function TypeCard({ profile, save, busy, canEdit }: { profile: CustomerProfile; save: Save; busy: boolean; canEdit: boolean }) {
  const tr = useAdminT()
  const current = profile.customer.customerType || 'retail'
  const [type, setType] = useState<CustomerType>(current)
  useEffect(() => setType(current), [current])
  return (
    <Section title={tr('cust.f.type')}>
      {!canEdit ? (
        <p className="text-sm">{TYPE_LABELS[current]}</p>
      ) : (
      <>
      <Select
        aria-label={tr('cust.f.type')}
        value={type}
        onChange={(e) => setType(e.target.value as CustomerType)}
        options={(Object.keys(TYPE_LABELS) as CustomerType[]).map((k) => ({ value: k, label: TYPE_LABELS[k] }))}
      />
      <p className="mt-2 text-xs text-[var(--fg-muted)]">
        {tr('ppl.ov.typeHint')}
      </p>
      <div className="mt-3">
        <Button
          size="sm"
          loading={busy}
          disabled={type === current}
          onClick={() => void save({ customerType: type }, tr('ppl.ov.typeSaved'))}
        >
          {tr('ppl.ov.saveType')}
        </Button>
      </div>
      </>
      )}
    </Section>
  )
}

/* ---------- Business info ---------- */

function BusinessCard({ profile, save, busy, canEdit }: { profile: CustomerProfile; save: Save; busy: boolean; canEdit: boolean }) {
  const tr = useAdminT()
  const b = profile.customer.business || {}
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<BusinessInfo>(b)
  return (
    <Section
      title={tr('ppl.ov.business')}
      actions={
        editing || !canEdit ? null : (
          <Button size="sm" variant="outline" onClick={() => { setForm(profile.customer.business || {}); setEditing(true) }}>
            {tr('ppl.edit')}
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await save({ business: form }, tr('ppl.ov.businessSaved'))) setEditing(false)
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {BUSINESS_FIELDS.map((f) => (
              <Input
                key={f.key}
                label={f.label}
                value={form[f.key] || ''}
                onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy}>
              {tr('ppl.save')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {tr('ppl.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="divide-y divide-[var(--border)]">
          {BUSINESS_FIELDS.map((f) => (
            <KV key={f.key} label={f.label}>
              {b[f.key] || '—'}
            </KV>
          ))}
        </dl>
      )}
    </Section>
  )
}

/* ---------- Wholesale ---------- */

function WholesaleCard({
  profile,
  save,
  review,
  busy,
  canEdit,
}: {
  profile: CustomerProfile
  save: Save
  review: Review
  busy: boolean
  canEdit: boolean
}) {
  const tr = useAdminT()
  const c = profile.customer
  const w = c.wholesale || { status: 'none' as const }
  const tiers = profile.wholesaleTiers
  const [tierId, setTierId] = useState(w.tierId || tiers[0]?.id || '')
  const [approveType, setApproveType] = useState<'wholesale' | 'business'>(w.requestedType || 'wholesale')
  const [terms, setTerms] = useState(w.paymentTerms || '')
  const [reason, setReason] = useState('')
  const [mode, setMode] = useState<'idle' | 'reject'>('idle')
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  useEffect(() => {
    setTierId(w.tierId || tiers[0]?.id || '')
    setTerms(w.paymentTerms || '')
  }, [w.tierId, w.paymentTerms, tiers])

  const reviewedBy = typeof w.reviewedBy === 'string' ? w.reviewedBy : w.reviewedBy?.name
  const tierOptions = tiers.map((t) => ({ value: t.id, label: `${t.name} (−${t.discountPercent}%)` }))
  const noTiers = (
    <p className="rounded-xl bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-3 py-2 text-xs text-[var(--warning)]">
      {tr('ppl.ov.noTiers')}
    </p>
  )

  return (
    <Section title={tr('ppl.ov.wholesale')}>
      <dl className="divide-y divide-[var(--border)]">
        <KV label={tr('ppl.col.status')}>
          <WholesaleStatusBadge status={w.status} />
        </KV>
        {c.tier ? (
          <KV label={tr('ppl.ov.tier')}>
            {c.tier.name} (−{c.tier.discountPercent}%)
          </KV>
        ) : null}
        {w.requestedType ? <KV label={tr('ppl.ov.requestedType')}>{TYPE_LABELS[w.requestedType]}</KV> : null}
        {w.requestedAt ? <KV label={tr('ppl.ov.requested')}>{formatDateTime(w.requestedAt)}</KV> : null}
        {w.reviewedAt ? (
          <KV label={tr('ppl.ov.reviewed')}>
            {formatDateTime(w.reviewedAt)}
            {reviewedBy ? ` · ${tr('ppl.act.by', { name: reviewedBy })}` : ''}
          </KV>
        ) : null}
        {w.paymentTerms ? <KV label={tr('ppl.ov.terms')}>{w.paymentTerms}</KV> : null}
        {w.status === 'rejected' && w.rejectionReason ? <KV label={tr('ppl.ov.rejectReason')}>{w.rejectionReason}</KV> : null}
      </dl>
      {w.applicationMessage ? (
        <div className="mt-3 rounded-xl bg-[var(--bg-muted)] p-3 text-sm">
          <p className="text-xs text-[var(--fg-muted)]">{tr('ppl.ov.appMessage')}</p>
          <p className="mt-1 whitespace-pre-wrap">{w.applicationMessage}</p>
        </div>
      ) : null}

      {canEdit && w.status !== 'approved' ? (
        <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
          {w.status !== 'pending' ? (
            <p className="text-xs text-[var(--fg-muted)]">
              {tr('ppl.ov.retailHint')}
            </p>
          ) : null}
          {mode === 'reject' ? (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault()
                if (!reason.trim()) return
                if (await review({ action: 'reject', reason: reason.trim() }, tr('ppl.ov.rejected'))) {
                  setMode('idle')
                  setReason('')
                }
              }}
            >
              <Textarea
                label={tr('ppl.ov.rejectLabel')}
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" variant="danger" loading={busy} disabled={!reason.trim()}>
                  {tr('ppl.ov.rejectApp')}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setMode('idle')}>
                  {tr('ppl.cancel')}
                </Button>
              </div>
            </form>
          ) : (
            <>
              {tiers.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select label={tr('ppl.ov.tier')} value={tierId} onChange={(e) => setTierId(e.target.value)} options={tierOptions} />
                  <Select
                    label={tr('cust.f.type')}
                    value={approveType}
                    onChange={(e) => setApproveType(e.target.value as 'wholesale' | 'business')}
                    options={[
                      { value: 'wholesale', label: tr('cust.type.wholesale') },
                      { value: 'business', label: tr('cust.type.business') },
                    ]}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label={tr('ppl.ov.termsOpt')}
                      placeholder={tr('ppl.ov.termsPh')}
                      maxLength={200}
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                noTiers
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  loading={busy}
                  disabled={!tierId || !tiers.length}
                  onClick={() =>
                    void review(
                      {
                        action: 'approve',
                        tierId,
                        customerType: approveType,
                        paymentTerms: terms.trim() || undefined,
                      },
                      w.status === 'pending' ? tr('ppl.ov.approved') : tr('ppl.ov.upgraded')
                    )
                  }
                >
                  {w.status === 'pending' ? tr('ppl.ov.approve') : approveType === 'business' ? tr('ppl.ov.makeBusiness') : tr('ppl.ov.makeWholesale')}
                </Button>
                {w.status === 'pending' ? (
                  <Button size="sm" variant="outline" onClick={() => setMode('reject')}>
                    {tr('ppl.ov.reject')}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}

      {canEdit && w.status === 'approved' ? (
        <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
          {tiers.length ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Select label={tr('ppl.ov.changeTier')} value={tierId} onChange={(e) => setTierId(e.target.value)} options={tierOptions} />
              </div>
              <Button
                size="sm"
                variant="outline"
                className="sm:mb-1"
                loading={busy}
                disabled={!tierId || tierId === w.tierId}
                onClick={() => void save({ tierId }, tr('ppl.ov.tierSaved'))}
              >
                {tr('ppl.ov.saveTier')}
              </Button>
            </div>
          ) : (
            noTiers
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Input
                label={tr('ppl.ov.terms')}
                maxLength={200}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="sm:mb-1"
              loading={busy}
              disabled={terms === (w.paymentTerms || '')}
              onClick={() => void save({ paymentTerms: terms.trim() }, tr('ppl.ov.termsSaved'))}
            >
              {tr('ppl.ov.saveTerms')}
            </Button>
          </div>
          <Button size="sm" variant="ghost" className="text-[var(--danger)]" onClick={() => setConfirmRevoke(true)}>
            {tr('ppl.ov.revokeBtn')}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmRevoke}
        title={tr('ppl.ov.revokeTitle')}
        description={tr('ppl.ov.revokeDesc')}
        confirmLabel={tr('ppl.ov.revoke')}
        loading={busy}
        onClose={() => setConfirmRevoke(false)}
        onConfirm={async () => {
          if (await review({ action: 'revoke' }, tr('ppl.ov.revoked'))) setConfirmRevoke(false)
        }}
      />
    </Section>
  )
}

export function ProfileOverview({
  profile,
  save,
  review,
  busy,
  canEdit,
}: {
  profile: CustomerProfile
  save: Save
  review: Review
  busy: boolean
  /** Staff without 'customers:write' (orders, support) see the details without edit buttons */
  canEdit: boolean
}) {
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <PersonalCard profile={profile} save={save} busy={busy} canEdit={canEdit} />
        <NotesCard profile={profile} save={save} busy={busy} canEdit={canEdit} />
      </div>
      <div className="min-w-0 space-y-4">
        <WholesaleCard profile={profile} save={save} review={review} busy={busy} canEdit={canEdit} />
        <TypeCard profile={profile} save={save} busy={busy} canEdit={canEdit} />
        <BusinessCard profile={profile} save={save} busy={busy} canEdit={canEdit} />
      </div>
    </div>
  )
}
