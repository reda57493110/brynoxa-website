import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { ordersApi } from '@/api/ordersApi'
import { couponsApi } from '@/api/couponsApi'
import { settingsApi } from '@/api/settingsApi'
import { wholesaleApi } from '@/api/wholesaleApi'
import { getErrorMessage } from '@/api/client'
import { Container } from '@/components/ui/Container'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHero } from '@/components/layout/PageHero'
import { surfaceCard } from '@/components/layout/pageStyles'
import { LegalConsent } from '@/components/legal/LegalConsent'
import { CheckoutHeader } from '@/components/checkout/CheckoutHeader'
import { CheckoutCustomerSection } from '@/components/checkout/CheckoutCustomerSection'
import { CheckoutCouponNote } from '@/components/checkout/CheckoutCouponNote'
import { CheckoutSummaryItems } from '@/components/checkout/CheckoutSummaryItems'
import { CheckoutTotals } from '@/components/checkout/CheckoutTotals'
import { CheckoutPaymentNote } from '@/components/checkout/CheckoutPaymentNote'
import { CheckoutMobileBar } from '@/components/checkout/CheckoutMobileBar'
import { useCartStore } from '@/store/cartStore'
import { useCartLiveProducts } from '@/hooks/useCartLiveProducts'
import { useAuthStore } from '@/store/authStore'
import { useLocaleStore } from '@/store/localeStore'
import { toast } from '@/store/toastStore'
import { saveGuestReceipt } from '@/lib/guestReceipt'
import { linkPushToOrder } from '@/lib/push'
import { deliveryAlwaysIncluded, resolveShippingFee } from '@/lib/shipping'
import { orderDeposit } from '@/lib/deposit'
import { wholesaleUnitPrice } from '@/lib/wholesale'
import { trackBeginCheckout, trackPurchase } from '@/lib/analytics'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/cn'
import type { Address, Product } from '@/types'
import { validCustomerPhone } from '@/lib/siteContact'
import { readUtm } from '@/lib/adTracking'

export function Checkout() {
  const t = useT()
  const locale = useLocaleStore((s) => s.locale)
  usePageTitle(t('checkout.title'), { noIndex: true })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const items = useCartStore((s) => s.items)
  const clear = useCartStore((s) => s.clear)
  const cartSubtotal = useCartStore((s) => s.subtotal())
  const user = useAuthStore((s) => s.user)
  const setAuth = useAuthStore((s) => s.setAuth)
  const isAuth = Boolean(user)
  const beganCheckout = useRef(false)

  useEffect(() => {
    if (!items.length || beganCheckout.current) return
    beganCheckout.current = true
    trackBeginCheckout(
      items.map((i) => ({
        item_id: i.productId,
        item_name: i.name,
        item_sku: i.sku,
        price: i.price,
        quantity: i.qty,
      })),
      cartSubtotal
    )
  }, [items, cartSubtotal])

  const emptyAddress: Address = {
    label: t('account.homeLabel'),
    fullName: '',
    line1: '',
    city: '',
    phone: '',
    country: 'MA',
    postalCode: '00000',
  }
  const emptyAddressRef = useRef(emptyAddress)
  emptyAddressRef.current = emptyAddress

  const defaultAddr = user?.addresses?.find((a) => a.isDefault) || user?.addresses?.[0]
  const [address, setAddress] = useState<Address>({
    ...emptyAddress,
    fullName: defaultAddr?.fullName || user?.name || '',
    line1: defaultAddr?.line1 || '',
    city: defaultAddr?.city || '',
    phone: defaultAddr?.phone || user?.phone || '',
    label: defaultAddr?.label || t('account.homeLabel'),
    country: 'MA',
    postalCode: '00000',
  })
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddr?._id || '')
  const [email, setEmail] = useState(user?.email || '')
  // Not signed in: a guest gives only name, phone, address and city; an email only to create an account
  const [mode, setMode] = useState<'guest' | 'account'>('guest')
  const createAccount = mode === 'account'
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [discount, setDiscount] = useState(0)
  const [note, setNote] = useState('')
  const [validating, setValidating] = useState(false)
  const [stockChecking, setStockChecking] = useState(false)
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!user) return
    setEmail(user.email)
    const nextDefault = user.addresses.find((a) => a.isDefault) || user.addresses[0]
    if (nextDefault) {
      setSelectedAddressId(nextDefault._id || '')
      setAddress({
        ...emptyAddressRef.current,
        ...nextDefault,
        country: nextDefault.country || 'MA',
        postalCode: nextDefault.postalCode || '00000',
      })
    }
    // Only when someone else signs in: a background session refresh must not replace what was typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id])

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await settingsApi.get()).data.data,
  })

  // Today's product data: prices (the cart is brought up to date), stock check on submit, and
  // deposit rules shown before ordering
  const currentProducts = useCartLiveProducts()

  // Approved wholesale customers are charged their tier price by the server; mirror it here.
  // If the request fails we show retail totals (the server stays authoritative).
  const wholesalePricing = useQuery({
    queryKey: ['wholesale-pricing', user?._id],
    queryFn: async () => (await wholesaleApi.pricing()).data.data,
    enabled: isAuth,
    retry: false,
  })
  const wholesaleTerms =
    isAuth && !wholesalePricing.isError ? (wholesalePricing.data?.terms ?? null) : null
  const chargedLines = (products: Product[]) =>
    items.map((item) => {
      const product = products.find((p) => p._id === item.productId)
      const list = product?.price ?? item.price
      const charged = wholesaleTerms
        ? wholesaleUnitPrice(list, wholesaleTerms.discountPercent)
        : list
      return { item, product, list, charged }
    })
  // Totals from today's prices (the server charges these), for retail and wholesale customers
  const sumOf = (lines: ReturnType<typeof chargedLines>, pick: (line: ReturnType<typeof chargedLines>[number]) => number) =>
    Math.round(lines.reduce((acc, line) => acc + pick(line) * line.item.qty, 0) * 100) / 100
  const lines = chargedLines(currentProducts.data ?? [])
  const listSubtotal = sumOf(lines, (l) => l.list)
  const wholesaleDiscount = wholesaleTerms ? sumOf(lines, (l) => l.list - l.charged) : 0
  const subtotal = sumOf(lines, (l) => l.charged)

  const taxRate = settings.data?.taxRate ?? 0
  const taxable = Math.max(0, subtotal - discount)
  // Same as the server: free shipping is checked after the coupon
  const shipping = resolveShippingFee(settings.data, address.city, taxable)
  // Rounded to the centime, exactly as the server charges (backend order.service.ts priceOrder)
  const tax = Math.round(((taxable * taxRate) / 100) * 100) / 100
  const total = Math.round((taxable + shipping + tax) * 100) / 100
  const cityRateOptions = settings.data?.shippingByCity ?? []
  // Delivery is part of the product prices (no fee anywhere): shown as "Included"
  const deliveryIncluded = deliveryAlwaysIncluded(settings.data)
  const freeShippingMin = settings.data?.freeShippingMin ?? 0
  const qualifiesFreeShipping = freeShippingMin > 0 && taxable >= freeShippingMin

  const depositFor = (products: Product[]) =>
    orderDeposit(
      chargedLines(products).map(({ item, product, charged }) => ({
        rule: product?.deposit,
        price: charged,
        qty: item.qty,
      })),
      total
    )
  const wholesaleBadge = wholesaleTerms ? (
    <p className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/40 bg-[var(--brand)]/[0.06] px-2.5 py-1 text-xs font-medium text-[var(--brand-text)]">
      <SiteIcon name="package-check" size={12} />
      {t('wholesale.checkoutBadge')}
    </p>
  ) : null
  const deposit = depositFor(currentProducts.data ?? [])

  const placeOrder = useMutation({
    mutationFn: () =>
      ordersApi.create({
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
        shippingAddress: {
          label: address.label,
          fullName: address.fullName,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode || '00000',
          country: address.country || 'MA',
          phone: address.phone,
        },
        couponCode: appliedCoupon || undefined,
        customerNote: note || undefined,
        email: !isAuth && createAccount ? email.trim() : undefined,
        password: !isAuth && createAccount ? password : undefined,
        utm: readUtm(),
      }),
    onSuccess: (res) => {
      const payload = res.data.data
      const order = payload.order
      trackPurchase({
        transactionId: order.orderNumber,
        value: order.pricing?.total ?? subtotal,
        coupon: appliedCoupon || undefined,
        items: items.map((i) => ({
          item_id: i.productId,
          item_name: i.name,
          item_sku: i.sku,
          price: i.price,
          quantity: i.qty,
        })),
      })
      if (payload.user && payload.accessToken) {
        setAuth(payload.user, payload.accessToken)
      } else if (!isAuth && payload.receiptToken) {
        saveGuestReceipt(order.orderNumber, payload.receiptToken, order)
      }
      void linkPushToOrder(
        locale,
        payload.receiptToken
          ? { orderNumber: order.orderNumber, token: payload.receiptToken }
          : undefined
      ).catch(() => undefined)
      clear()
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success(t('checkout.orderPlaced'))
      navigate(`/order-confirmation/${order.orderNumber}`)
    },
    onError: (e) => {
      setFormError(getErrorMessage(e))
      toast.error(getErrorMessage(e))
    },
  })

  const validateCoupon = async (code = couponCode, quiet = false) => {
    if (!code.trim()) {
      setDiscount(0)
      setAppliedCoupon('')
      return
    }
    setValidating(true)
    couponCheckedFor.current = subtotal
    try {
      const res = await couponsApi.validate(
        code.trim(),
        subtotal,
        items.map((i) => ({ productId: i.productId, qty: i.qty }))
      )
      setDiscount(res.data.data.discount || 0)
      setAppliedCoupon(code.trim().toUpperCase())
      if (!quiet) toast.success(t('checkout.couponApplied'))
    } catch (e) {
      setDiscount(0)
      setAppliedCoupon('')
      toast.error(getErrorMessage(e, t('checkout.invalidCoupon')))
    } finally {
      setValidating(false)
    }
  }

  // The discount was worked out for one subtotal: when the cart or its prices change, check the
  // applied coupon again (quietly) so the summary always matches what the server will charge
  const couponCheckedFor = useRef<number | null>(null)
  useEffect(() => {
    if (!appliedCoupon || validating || couponCheckedFor.current === subtotal) return
    void validateCoupon(appliedCoupon, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, appliedCoupon])

  if (!items.length) {
    return (
      <>
        <PageHero compact
          kicker={t('checkout.kicker')}
          title={t('checkout.heading')}
          description={t('checkout.emptyHero')}
        />
        <Container className="py-5 sm:py-10">
          <EmptyState
            title={t('checkout.emptyTitle')}
            description={t('checkout.emptyBody')}
            actionLabel={t('checkout.goShop')}
            onAction={() => navigate('/shop')}
          />
        </Container>
      </>
    )
  }

  const set = (key: keyof Address, value: string) =>
    setAddress((prev) => ({ ...prev, [key]: value }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')

    // The phone is how we confirm and deliver: a full Moroccan / international number
    if (!validCustomerPhone(address.phone)) {
      setFormError(t('checkout.phoneInvalid'))
      return
    }
    if (!isAuth && createAccount) {
      if (!email.trim() || !email.includes('@')) {
        setFormError(t('checkout.emailRequired'))
        return
      }
      if (password.length < 6) {
        setFormError(t('checkout.passwordMin'))
        return
      }
      if (password !== confirmPassword) {
        setFormError(t('checkout.passwordMismatch'))
        return
      }
    }

    setStockChecking(true)
    try {
      const fresh = await currentProducts.refetch({ throwOnError: true })
      const latest = fresh.data ?? []

      const stockIssue = items.find((item) => {
        const current = latest.find((product) => product._id === item.productId)
        return !current || current.stock < item.qty
      })
      if (stockIssue) {
        setFormError(t('checkout.stockChanged', { name: stockIssue.name }))
        return
      }
      // Never place an order at other prices than the ones on screen
      if (sumOf(chargedLines(latest), (l) => l.charged) !== subtotal) {
        useCartStore.getState().syncLive(latest)
        setFormError(t('checkout.pricesChanged'))
        return
      }
      // Never place an order with a different deposit than the one on screen
      if (depositFor(latest) !== deposit) {
        setFormError(t('deposit.changed'))
        return
      }

      placeOrder.mutate()
    } catch (e) {
      setFormError(getErrorMessage(e, t('checkout.stockCheckFailed')))
    } finally {
      setStockChecking(false)
    }
  }

  const itemCount = items.reduce((n, i) => n + i.qty, 0)
  const busy = placeOrder.isPending || stockChecking || settings.isLoading || currentProducts.isLoading

  const summaryItems = (
    <CheckoutSummaryItems items={items} products={currentProducts.data} lines={lines} />
  )

  const totalsRows = (
    <CheckoutTotals
      listSubtotal={listSubtotal}
      wholesaleTerms={wholesaleTerms}
      wholesaleDiscount={wholesaleDiscount}
      discount={discount}
      appliedCoupon={appliedCoupon}
      shipping={shipping}
      deliveryIncluded={deliveryIncluded}
      taxRate={taxRate}
      tax={tax}
      total={total}
      deposit={deposit}
    />
  )

  // How payment works, said once (next to the total) instead of in its own section and badges
  const paymentNote = <CheckoutPaymentNote />

  return (
    <>
      <Container className="pb-32 pt-4 sm:pb-12 sm:pt-8">
        {/* Compact header: back to cart, title, progress */}
        <CheckoutHeader />

        <form
          id="checkout-form"
          className="mt-4 grid gap-4 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-8"
          onSubmit={onSubmit}
        >
          <div className="space-y-4 sm:space-y-5">
            {/* 1. Who and where: a guest needs only name, phone, address and city */}
            <CheckoutCustomerSection
              isAuth={isAuth}
              user={user}
              mode={mode}
              setMode={setMode}
              createAccount={createAccount}
              address={address}
              setAddress={setAddress}
              set={set}
              emptyAddress={emptyAddress}
              selectedAddressId={selectedAddressId}
              setSelectedAddressId={setSelectedAddressId}
              email={email}
              setEmail={setEmail}
              password={password}
              setPassword={setPassword}
              confirmPassword={confirmPassword}
              setConfirmPassword={setConfirmPassword}
              cityRateOptions={cityRateOptions}
              deliveryIncluded={deliveryIncluded}
              qualifiesFreeShipping={qualifiesFreeShipping}
              shipping={shipping}
            />

            {/* 2. Coupon and note: folded, most people have neither */}
            <CheckoutCouponNote
              couponCode={couponCode}
              setCouponCode={setCouponCode}
              appliedCoupon={appliedCoupon}
              setAppliedCoupon={setAppliedCoupon}
              discount={discount}
              setDiscount={setDiscount}
              validating={validating}
              validateCoupon={validateCoupon}
              note={note}
              setNote={setNote}
            />

            {formError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                <SiteIcon name="alert" size={16} className="mt-0.5 shrink-0" />
                {formError}
              </p>
            ) : null}

            {/* Phones: one card with the products, the totals and how to pay, above the Place order bar */}
            <div className={cn(surfaceCard, 'space-y-4 p-4 lg:hidden')}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold">{t('checkout.orderSummary')}</h2>
                <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-xs text-[var(--fg-muted)]">
                  {t('cart.itemsInCart', { count: itemCount })}
                </span>
              </div>
              {wholesaleBadge}
              {summaryItems}
              <div className="border-t border-[var(--border)] pt-4">{totalsRows}</div>
              {paymentNote}
              <LegalConsent action="order" className="text-center" />
            </div>
          </div>

          <aside
            className={cn(
              surfaceCard,
              'hidden h-fit p-6 lg:sticky lg:top-[calc(var(--nav-height)+0.75rem)] lg:block'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">{t('checkout.orderSummary')}</h2>
              <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-xs text-[var(--fg-muted)]">
                {t('cart.itemsInCart', { count: itemCount })}
              </span>
            </div>
            {wholesaleBadge ? <div className="mt-2">{wholesaleBadge}</div> : null}
            <div className="mt-5 max-h-[18rem] overflow-y-auto pe-1 pt-1.5 [scrollbar-width:thin]">{summaryItems}</div>
            <div className="mt-5 border-t border-[var(--border)] pt-4">{totalsRows}</div>
            <Button type="submit" className="mt-5 h-12 w-full rounded-full text-base" loading={busy} disabled={settings.isLoading || currentProducts.isLoading}>
              {t('checkout.placeOrder')}
              <SiteIcon name="arrow-right" size={16} className="rtl:rotate-180" />
            </Button>
            <div className="mt-4">{paymentNote}</div>
            <LegalConsent action="order" className="mt-3 text-center" />
          </aside>
        </form>
      </Container>

      <CheckoutMobileBar
        total={total}
        deposit={deposit}
        busy={busy}
        disabled={settings.isLoading || currentProducts.isLoading}
      />
    </>
  )
}
