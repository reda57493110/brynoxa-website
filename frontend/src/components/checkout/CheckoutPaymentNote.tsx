/** Checkout "how payment works" note shown next to the total (phones and computers). Used by pages/store/Checkout.tsx. */
import { SiteIcon } from '@/components/ui/SiteIcon'
import { HelpLink } from '@/components/help/HelpLink'
import { useT } from '@/hooks/useT'

export function CheckoutPaymentNote() {
  const t = useT()
  return (
    <div className="rounded-xl bg-[var(--bg-muted)] px-3 py-2.5 text-xs leading-relaxed text-[var(--fg-muted)]">
      <p className="flex items-start gap-2">
        <SiteIcon name="banknote" size={16} className="mt-0.5 shrink-0 text-[var(--brand-text)]" />
        <span>
          <span className="font-semibold text-[var(--fg)]">{t('checkout.heroKicker')}</span> · {t('checkout.paymentBody')}{' '}
        </span>
      </p>
      <HelpLink guide="pay" label={t('help.ctxPay')} className="mt-1.5 ps-6" />
    </div>
  )
}
