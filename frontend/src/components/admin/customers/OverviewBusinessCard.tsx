/** Business info card of the customer Overview tab (company, contact, tax id; edit form). Used by ProfileOverview. */
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import type { BusinessInfo, CustomerProfile } from '@/types'
import { KV, Section } from './shared'
import { useAdminT } from '@/store/adminLangStore'
import { at } from '@/i18n/admin'
import type { Save } from './ProfileOverview'

const BUSINESS_FIELDS: { key: keyof BusinessInfo; label: string }[] = [
  { key: 'companyName', get label() { return at('ppl.ov.company') } },
  { key: 'contactName', get label() { return at('ppl.ov.contact') } },
  { key: 'email', get label() { return at('ppl.ov.bizEmail') } },
  { key: 'phone', get label() { return at('ppl.ov.bizPhone') } },
  { key: 'address', get label() { return at('ppl.ov.address') } },
  { key: 'taxId', get label() { return at('ppl.ov.taxId') } },
]

export function BusinessCard({ profile, save, busy, canEdit }: { profile: CustomerProfile; save: Save; busy: boolean; canEdit: boolean }) {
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
