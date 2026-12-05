/** Checkout step 1 "Your info": guest / account choice, saved addresses, name, phone, address, city and account fields. Used by pages/store/Checkout.tsx. */
import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import { SiteIcon, type SiteIconName } from '@/components/ui/SiteIcon'
import { Input } from '@/components/ui/Input'
import { surfaceCard } from '@/components/layout/pageStyles'
import { GoogleSignIn } from '@/components/auth/GoogleSignIn'
import { toast } from '@/store/toastStore'
import { formatCurrency } from '@/lib/format'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'
import type { Address, User } from '@/types'

type Props = {
  isAuth: boolean
  user: User | null
  mode: 'guest' | 'account'
  setMode: (mode: 'guest' | 'account') => void
  createAccount: boolean
  address: Address
  setAddress: Dispatch<SetStateAction<Address>>
  set: (key: keyof Address, value: string) => void
  emptyAddress: Address
  selectedAddressId: string
  setSelectedAddressId: (id: string) => void
  email: string
  setEmail: (value: string) => void
  password: string
  setPassword: (value: string) => void
  confirmPassword: string
  setConfirmPassword: (value: string) => void
  cityRateOptions: { city: string; rate: number }[]
  deliveryIncluded: boolean
  qualifiesFreeShipping: boolean
  shipping: number
}

export function CheckoutCustomerSection({
  isAuth,
  user,
  mode,
  setMode,
  createAccount,
  address,
  setAddress,
  set,
  emptyAddress,
  selectedAddressId,
  setSelectedAddressId,
  email,
  setEmail,
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  cityRateOptions,
  deliveryIncluded,
  qualifiesFreeShipping,
  shipping,
}: Props) {
  const t = useT()
  return (
    <section className={cn(surfaceCard, 'p-4 sm:p-6')}>
      <SectionTitle n={1} icon="truck" title={t('checkout.yourInfo')} />
      {!isAuth ? (
        <>
          {/* One click: signed in with Google, the order goes on here (name and email filled in) */}
          <div className="mt-4">
            <GoogleSignIn
              onSignedIn={(u) => {
                setAddress((a) => ({ ...a, fullName: a.fullName || u.name }))
                toast.success(t('auth.welcomeBack'))
              }}
            />
          </div>
          <div role="radiogroup" aria-label={t('checkout.yourInfo')} className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-muted)] p-1">
            {(['guest', 'account'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  'h-9 rounded-full px-2 text-xs font-semibold transition sm:text-sm',
                  mode === m ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-soft' : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                )}
              >
                {m === 'guest' ? t('checkout.asGuest') : t('checkout.withAccount')}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--fg-muted)]">
            {createAccount ? t('checkout.createAccountHint') : t('checkout.asGuestHint')}{' '}
            {t('checkout.haveAccount')}{' '}
            <Link
              to="/login"
              state={{ from: '/checkout' }}
              className="font-medium text-[var(--brand-text)] underline-offset-2 hover:underline"
            >
              {t('checkout.signIn')}
            </Link>
          </p>
        </>
      ) : null}
      {isAuth && user?.addresses?.length ? (
        <label className="mt-4 flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{t('account.addresses')}</span>
          <select
            value={selectedAddressId}
            onChange={(e) => {
              const id = e.target.value
              setSelectedAddressId(id)
              const selected = user.addresses.find((item) => item._id === id)
              setAddress(
                selected
                  ? {
                      ...emptyAddress,
                      ...selected,
                      country: selected.country || 'MA',
                      postalCode: selected.postalCode || '00000',
                    }
                  : emptyAddress
              )
            }}
            className="h-11 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] px-3.5 text-[var(--fg)] outline-none ring-brand"
          >
            <option value="">{t('account.addAddress')}</option>
            {user.addresses.map((saved) => (
              <option key={saved._id} value={saved._id}>
                {saved.label} — {saved.line1}, {saved.city}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Input
          label={t('checkout.fullName')}
          autoComplete="name"
          value={address.fullName}
          onChange={(e) => set('fullName', e.target.value)}
          required
        />
        <Input
          label={t('ui.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          value={address.phone}
          onChange={(e) => set('phone', e.target.value)}
          required
        />
        <div className="sm:col-span-2">
          <Input
            label={t('checkout.address')}
            autoComplete="street-address"
            value={address.line1}
            onChange={(e) => set('line1', e.target.value)}
            required
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label={t('checkout.city')}
            autoComplete="address-level2"
            value={address.city}
            onChange={(e) => set('city', e.target.value)}
            list={cityRateOptions.length ? 'checkout-city-rates' : undefined}
            required
          />
        </div>
        {cityRateOptions.length ? (
          <datalist id="checkout-city-rates">
            {cityRateOptions.map((row) => (
              <option key={row.city} value={row.city} />
            ))}
          </datalist>
        ) : null}
        {address.city.trim() && !deliveryIncluded ? (
          <p className="flex items-center gap-1.5 text-xs text-[var(--fg-muted)] sm:col-span-2">
            <SiteIcon name="truck" size={13} className="text-[var(--brand-text)]" />
            {qualifiesFreeShipping || shipping === 0
              ? t('cart.freeShippingUnlocked')
              : t('checkout.shippingForCity', { amount: formatCurrency(shipping) })}
          </p>
        ) : null}
        {!isAuth && createAccount ? (
          <>
            <div className="sm:col-span-2">
              <Input
                label={t('ui.email')}
                type="email"
                autoComplete="email"
                inputMode="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Input
              label={t('ui.password')}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
            <Input
              label={t('checkout.confirmPassword')}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
            />
          </>
        ) : null}
      </div>
    </section>
  )
}

function SectionTitle({ n, icon, title, optional }: { n: number; icon: SiteIconName; title: string; optional?: string }) {
  return (
    <h2 className="flex items-center gap-2.5 font-display text-base font-semibold sm:text-lg">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-xs font-bold text-[var(--brand-text)]">
        {n}
      </span>
      {title}
      {optional ? <span className="text-xs font-normal text-[var(--fg-muted)]">{optional}</span> : null}
      <SiteIcon name={icon} size={16} className="ms-auto text-[var(--fg-muted)]" />
    </h2>
  )
}
