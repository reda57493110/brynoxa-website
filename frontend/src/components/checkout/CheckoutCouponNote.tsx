/** Checkout step 2: the folded coupon code and order note box. Used by pages/store/Checkout.tsx. */
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { surfaceCard } from '@/components/layout/pageStyles'
import { formatCurrency } from '@/lib/format'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'

type Props = {
  couponCode: string
  setCouponCode: (value: string) => void
  appliedCoupon: string
  setAppliedCoupon: (value: string) => void
  discount: number
  setDiscount: (value: number) => void
  validating: boolean
  validateCoupon: () => Promise<void>
  note: string
  setNote: (value: string) => void
}

export function CheckoutCouponNote({
  couponCode,
  setCouponCode,
  appliedCoupon,
  setAppliedCoupon,
  discount,
  setDiscount,
  validating,
  validateCoupon,
  note,
  setNote,
}: Props) {
  const t = useT()
  return (
    <details className={cn(surfaceCard, 'group')} open={Boolean(appliedCoupon || note) || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 p-4 font-display text-base font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
        <SiteIcon name="ticket" size={16} className="text-[var(--brand-text)]" />
        {t('checkout.couponOrNote')}
        <span className="text-xs font-normal text-[var(--fg-muted)]">{t('checkout.optional')}</span>
        {appliedCoupon && discount > 0 ? (
          <span className="text-xs font-medium text-[var(--success)]">-{formatCurrency(discount)}</span>
        ) : null}
        <SiteIcon name="chevron-down" size={16} className="ms-auto text-[var(--fg-muted)] transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-[var(--border)] p-4 sm:px-6">
        <div className="flex gap-2">
          <Input
            value={couponCode}
            onChange={(e) => {
              const next = e.target.value.toUpperCase()
              setCouponCode(next)
              // A different code than the applied one: no discount until it is applied
              if (appliedCoupon && next.trim() !== appliedCoupon) {
                setAppliedCoupon('')
                setDiscount(0)
              }
            }}
            placeholder={t('checkout.couponCode')}
            aria-label={t('checkout.couponCode')}
            className="uppercase placeholder:normal-case"
          />
          <Button
            type="button"
            variant="outline"
            loading={validating}
            onClick={() => void validateCoupon()}
            className="h-11 shrink-0 rounded-xl px-4"
          >
            {t('checkout.apply')}
          </Button>
        </div>
        {appliedCoupon && discount > 0 ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[var(--success)]">
            <SiteIcon name="check" size={12} />
            {t('checkout.couponApplied')}: {appliedCoupon} (-{formatCurrency(discount)})
          </p>
        ) : null}
        <div className="mt-4">
          <Textarea
            label={t('checkout.orderNote')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('checkout.notePlaceholder')}
            rows={2}
          />
        </div>
      </div>
    </details>
  )
}
