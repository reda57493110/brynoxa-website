/** Wholesale card of the customer Overview tab (status, approve / reject / revoke, tier and payment terms). Used by ProfileOverview. */
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDateTime } from '@/lib/format'
import type { CustomerProfile } from '@/types'
import { KV, Section, WholesaleStatusBadge } from './shared'
import { TYPE_LABELS } from './utils'
import { useAdminT } from '@/store/adminLangStore'
import type { Review, Save } from './ProfileOverview'

export function WholesaleCard({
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
