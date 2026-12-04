import { useEffect, useState } from 'react'
import { shownEmail } from '@/lib/orderOrigin'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/format'
import type {
  BillingAddress,
  CustomerProfile,
  CustomerType,
  CustomerUpdatePayload,
  WholesaleReviewPayload,
} from '@/types'
import { KV, Section, StatusBadge } from './shared'
import { TYPE_LABELS } from './utils'
import { useAdminT } from '@/store/adminLangStore'
import { at } from '@/i18n/admin'
import { BusinessCard } from './OverviewBusinessCard'
import { WholesaleCard } from './OverviewWholesaleCard'

export type Save = (payload: CustomerUpdatePayload, successMsg: string) => Promise<boolean>
export type Review = (payload: WholesaleReviewPayload, successMsg: string) => Promise<boolean>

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
