/**
 * Checkout totals rows: subtotal, wholesale and coupon discounts, shipping, tax, total and the deposit split.
 * Display only: every amount is worked out by pages/store/Checkout.tsx (same rules as the server) and passed in.
 */
import { formatCurrency } from '@/lib/format'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'
import type { WholesaleTerms } from '@/types'

type Props = {
  listSubtotal: number
  wholesaleTerms: WholesaleTerms | null
  wholesaleDiscount: number
  discount: number
  appliedCoupon: string
  shipping: number
  deliveryIncluded: boolean
  taxRate: number
  tax: number
  total: number
  deposit: number
}

export function CheckoutTotals({
  listSubtotal,
  wholesaleTerms,
  wholesaleDiscount,
  discount,
  appliedCoupon,
  shipping,
  deliveryIncluded,
  taxRate,
  tax,
  total,
  deposit,
}: Props) {
  const t = useT()
  const wholesaleRow =
    wholesaleTerms && wholesaleDiscount > 0 ? (
      <div className="flex justify-between gap-3">
        <span className="text-[var(--fg-muted)]">
          {t('wholesale.checkoutRow', {
            tier: wholesaleTerms.tierName,
            percent: wholesaleTerms.discountPercent,
          })}
        </span>
        <span className="shrink-0 text-[var(--success)]">-{formatCurrency(wholesaleDiscount)}</span>
      </div>
    ) : null
  const depositRows =
    deposit > 0 ? (
      <>
        <div className="flex justify-between gap-3 text-[var(--fg)]">
          <span>{t('deposit.payNow')}</span>
          <span className="font-semibold">{formatCurrency(deposit)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[var(--fg-muted)]">{t('deposit.payOnDelivery')}</span>
          <span>{formatCurrency(Math.max(0, total - deposit))}</span>
        </div>
        <p className="rounded-xl border border-[var(--brand)]/40 bg-[var(--brand)]/[0.06] px-3 py-2 text-xs leading-relaxed text-[var(--fg)]">
          {t('deposit.checkoutNote')}
        </p>
      </>
    ) : null

  return (
    <div className="space-y-2 text-sm">
      <div className="flex justify-between">
        <span className="text-[var(--fg-muted)]">{t('cart.subtotal')}</span>
        <span className="tabular-nums">{formatCurrency(listSubtotal)}</span>
      </div>
      {wholesaleRow}
      {discount > 0 ? (
        <div className="flex justify-between">
          <span className="text-[var(--fg-muted)]">
            {t('checkout.discount')}
            {appliedCoupon ? ` · ${appliedCoupon}` : ''}
          </span>
          <span className="tabular-nums text-[var(--success)]">-{formatCurrency(discount)}</span>
        </div>
      ) : null}
      <div className="flex justify-between">
        <span className="text-[var(--fg-muted)]">{t('checkout.shipping')}</span>
        <span className={cn('tabular-nums', shipping === 0 && 'font-medium text-[var(--success)]')}>
          {shipping > 0 ? formatCurrency(shipping) : deliveryIncluded ? t('cart.deliveryIncluded') : t('checkout.free')}
        </span>
      </div>
      {taxRate > 0 ? (
        <div className="flex justify-between">
          <span className="text-[var(--fg-muted)]">{t('checkout.tax')}</span>
          <span className="tabular-nums">{formatCurrency(tax)}</span>
        </div>
      ) : null}
      <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-3">
        <span className="font-display text-base font-semibold">{t('checkout.totalCod')}</span>
        <span className="font-display text-xl font-semibold tabular-nums">{formatCurrency(total)}</span>
      </div>
      {depositRows}
    </div>
  )
}
