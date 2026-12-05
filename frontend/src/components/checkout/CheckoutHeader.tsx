/** Checkout page header: back to cart, title and the three-step progress. Used by pages/store/Checkout.tsx. */
import { Link } from 'react-router-dom'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'

export function CheckoutHeader() {
  const t = useT()
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <Link
          to="/cart"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-text)] hover:underline sm:text-sm"
        >
          <SiteIcon name="arrow-left" size={13} className="rtl:rotate-180" />
          {t('checkout.backToCart')}
        </Link>
        <h1 id="page-heading" className="mt-1.5 flex items-center gap-2 font-display text-xl font-black uppercase tracking-tight sm:gap-2.5 sm:text-4xl">
          <span className="h-5 w-1 shrink-0 -skew-x-12 rounded-sm bg-[var(--brand)] shadow-[0_0_12px_rgb(0_194_255/0.7)] sm:h-8 sm:w-2" aria-hidden="true" />
          {t('checkout.heading')}
        </h1>
        <p className="mt-1 hidden text-sm text-[var(--fg-muted)] sm:block">{t('checkout.heroBody')}</p>
      </div>
      <ol className="flex items-center gap-2 text-[11px] font-medium sm:text-xs" aria-label={t('checkout.heading')}>
        {[
          { label: t('checkout.stepCart'), state: 'done' },
          { label: t('checkout.stepDetails'), state: 'current' },
          { label: t('checkout.stepDone'), state: 'next' },
        ].map((s, index) => (
          <li key={s.label} className="flex items-center gap-2" aria-current={s.state === 'current' ? 'step' : undefined}>
            {index > 0 ? (
              <span className={cn('h-px w-5 sm:w-8', s.state === 'next' ? 'bg-[var(--border)]' : 'bg-[var(--brand)]')} />
            ) : null}
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold',
                s.state === 'done' && 'bg-[var(--brand)] text-[var(--brand-fg)]',
                s.state === 'current' && 'border-2 border-[var(--brand)] text-[var(--brand-text)]',
                s.state === 'next' && 'border border-[var(--border)] text-[var(--fg-muted)]'
              )}
            >
              {s.state === 'done' ? <SiteIcon name="check" size={12} /> : index + 1}
            </span>
            <span className={s.state === 'next' ? 'text-[var(--fg-muted)]' : ''}>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
