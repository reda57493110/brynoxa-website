/** Checkout bar fixed at the bottom on phones: total, deposit to pay now and the Place order button. Used by pages/store/Checkout.tsx. */
import { Button } from '@/components/ui/Button'
import { formatCurrency } from '@/lib/format'
import { useT } from '@/hooks/useT'

type Props = {
  total: number
  deposit: number
  busy: boolean
  disabled: boolean
}

export function CheckoutMobileBar({ total, deposit, busy, disabled }: Props) {
  const t = useT()
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.12)] lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0">
          <p className="text-[11px] text-[var(--fg-muted)]">{t('checkout.totalCod')}</p>
          <p className="font-display text-lg font-semibold tabular-nums">{formatCurrency(total)}</p>
          {deposit > 0 ? (
            <p className="text-[11px] text-[var(--fg-muted)]">
              {t('deposit.payNow')}: {formatCurrency(deposit)}
            </p>
          ) : null}
        </div>
        <Button
          type="submit"
          form="checkout-form"
          className="h-12 flex-1 rounded-full text-sm sm:text-base"
          loading={busy}
          disabled={disabled}
        >
          {t('checkout.placeOrder')}
        </Button>
      </div>
    </div>
  )
}
