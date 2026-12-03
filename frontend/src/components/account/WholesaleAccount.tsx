import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { wholesaleApi, type BusinessApplication } from '@/api/wholesaleApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { surfaceCard } from '@/components/layout/pageStyles'
import { useAuthStore } from '@/store/authStore'
import { toast } from '@/store/toastStore'
import { formatDate } from '@/lib/format'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'

/** "A company buying for itself" or "a reseller": the two kinds of business account */
export function BusinessTypePicker({ value, onChange }: { value: 'business' | 'wholesale'; onChange: (v: 'business' | 'wholesale') => void }) {
  const t = useT()
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{t('wholesale.typeLabel')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(['business', 'wholesale'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn(
              'rounded-xl border px-3 py-2.5 text-start text-sm transition',
              value === v ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_10%,transparent)] font-semibold' : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            {t(v === 'business' ? 'wholesale.typeBusiness' : 'wholesale.typeWholesale')}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Account settings → Business account. Not a business yet: what it gives and a request form
 * (company, ICE…); request sent: "being reviewed"; refused: the reason and a new request;
 * approved: their tier, discount and payment terms. The owner decides in Admin → Business.
 */
export function WholesaleAccount({ className }: { className?: string }) {
  const t = useT()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [again, setAgain] = useState(false)
  const [form, setForm] = useState<BusinessApplication>({ customerType: 'business', companyName: '', taxId: '', phone: '', address: '', message: '' })

  const query = useQuery({
    queryKey: ['wholesale-me', user?._id],
    queryFn: async () => (await wholesaleApi.me()).data.data,
    enabled: Boolean(user && !user.isGuest && user.role === 'customer'),
  })
  const apply = useMutation({
    mutationFn: async () => (await wholesaleApi.apply({ ...form, companyName: form.companyName.trim() })).data.data,
    onSuccess: (data) => {
      qc.setQueryData(['wholesale-me', user?._id], data)
      setAgain(false)
      toast.success(t('wholesale.applied'))
    },
    onError: (e) => toast.error(getErrorMessage(e, t('wholesale.applyFail'))),
  })

  const data = query.data
  if (!user || !data) return null
  const set = (k: keyof BusinessApplication) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (form.companyName.trim().length >= 2) apply.mutate()
  }

  return (
    <section id="business" className={cn(surfaceCard, 'max-w-2xl scroll-mt-28 p-5 sm:p-6', className)}>
      <h2 className="font-display text-lg font-semibold">{t('wholesale.title')}</h2>

      {data.status === 'approved' ? (
        <div className="mt-3 rounded-xl border border-[var(--brand)]/40 bg-[var(--brand)]/[0.06] p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-[var(--fg)]">
            <SiteIcon name="shield" size={16} className="shrink-0 text-[var(--brand-text)]" />
            {t('wholesale.approvedTitle')}
          </p>
          {data.business?.companyName ? <p className="mt-1.5 text-[var(--fg-muted)]">{data.business.companyName}</p> : null}
          {data.terms ? (
            <>
              <p className="mt-2 text-[var(--fg)]">{t('wholesale.approvedTier', { tier: data.terms.tierName })}</p>
              <p className="mt-1 font-semibold text-[var(--brand-text)]">{t('wholesale.approvedDiscount', { percent: data.terms.discountPercent })}</p>
            </>
          ) : (
            <p className="mt-2 text-[var(--fg-muted)]">{t('wholesale.approvedNoTier')}</p>
          )}
          {data.paymentTerms ? (
            <p className="mt-2 text-[var(--fg-muted)]">
              {t('wholesale.paymentTerms')}: <span className="text-[var(--fg)]">{data.paymentTerms}</span>
            </p>
          ) : null}
        </div>
      ) : data.status === 'pending' ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] p-4 text-sm">
          <SiteIcon name="clock" size={16} className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <div>
            <p className="font-semibold">{t('wholesale.pendingTitle')}</p>
            <p className="mt-1 text-[var(--fg-muted)]">{t('wholesale.pendingBody', { date: data.requestedAt ? formatDate(data.requestedAt) : '' })}</p>
            {data.business?.companyName ? <p className="mt-1 text-[var(--fg-muted)]">{data.business.companyName}</p> : null}
          </div>
        </div>
      ) : data.status === 'rejected' && !again ? (
        <div className="mt-3 rounded-xl border border-[var(--border)] p-4 text-sm">
          <p className="font-semibold">{t('wholesale.rejectedTitle')}</p>
          {data.rejectionReason ? <p className="mt-1 text-[var(--fg-muted)]">{t('wholesale.rejectedBody', { reason: data.rejectionReason })}</p> : null}
          <Button size="sm" variant="outline" className="mt-3 rounded-full" onClick={() => setAgain(true)}>
            {t('wholesale.applyAgain')}
          </Button>
        </div>
      ) : (
        <form className="mt-3 space-y-3.5" onSubmit={submit}>
          <div>
            <p className="font-semibold">{t('wholesale.applyTitle')}</p>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">{t('wholesale.applyBody')}</p>
            <ul className="mt-2 grid gap-1 text-[13px] sm:grid-cols-3">
              {(['wholesale.perk1', 'wholesale.perk2', 'wholesale.perk3'] as const).map((k) => (
                <li key={k} className="flex items-center gap-1.5">
                  <SiteIcon name="check" size={14} className="shrink-0 text-[var(--success)]" />
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
          <BusinessTypePicker value={form.customerType ?? 'business'} onChange={(v) => setForm((f) => ({ ...f, customerType: v }))} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={t('wholesale.companyName')} value={form.companyName} onChange={set('companyName')} autoComplete="organization" maxLength={120} required />
            <Input label={t('wholesale.ice')} value={form.taxId} onChange={set('taxId')} dir="ltr" inputMode="numeric" maxLength={60} />
            <Input label={t('wholesale.phone')} value={form.phone} onChange={set('phone')} type="tel" dir="ltr" maxLength={40} />
            <Input label={t('wholesale.address')} value={form.address} onChange={set('address')} maxLength={300} />
          </div>
          <Textarea label={t('wholesale.message')} placeholder={t('wholesale.messagePh')} value={form.message} onChange={set('message')} rows={3} maxLength={1000} />
          <Button type="submit" loading={apply.isPending} disabled={form.companyName.trim().length < 2} className="rounded-full">
            <SiteIcon name="send" size={15} /> {t('wholesale.applyBtn')}
          </Button>
        </form>
      )}
    </section>
  )
}
