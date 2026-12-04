import { useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authApi } from '@/api/authApi'
import { getErrorMessage } from '@/api/client'
import { Container } from '@/components/ui/Container'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { WholesaleAccount } from '@/components/account/WholesaleAccount'
import { AccountHeader } from '@/components/layout/AccountHeader'
import { surfaceCard } from '@/components/layout/pageStyles'
import { useAuthStore } from '@/store/authStore'
import { useToastStore } from '@/store/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useT } from '@/hooks/useT'
import type { Address } from '@/types'

export function AccountSettings() {
  const t = useT()
  usePageTitle(t('account.settingsTitle'))
  const qc = useQueryClient()
  const setAuth = useAuthStore((s) => s.setAuth)
  const accessToken = useAuthStore((s) => s.accessToken)
  // Staff (not the owner) cannot change their own password: the owner sets it in Admin → Roles
  const role = useAuthStore((s) => s.user?.role)
  const passwordByOwner = Boolean(role && role !== 'customer' && role !== 'admin')
  const toast = useToastStore((s) => s.push)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()

  const emptyAddress: Omit<Address, '_id'> = {
    label: t('account.homeLabel'),
    fullName: '',
    line1: '',
    city: '',
    phone: '',
    country: 'MA',
    postalCode: '00000',
    isDefault: false,
  }

  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await authApi.me()).data.data,
  })

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [address, setAddress] = useState(emptyAddress)
  const [removeAddressId, setRemoveAddressId] = useState<string | null>(null)
  // A new address replaces the main one only when asked (the first address is always the main one)
  const [makeDefault, setMakeDefault] = useState(false)
  const hasAddresses = Boolean(me.data?.addresses?.length)

  useEffect(() => {
    if (me.data) {
      setName(me.data.name)
      setPhone(me.data.phone || '')
    }
  }, [me.data])

  const saveProfile = useMutation({
    mutationFn: () => authApi.updateProfile({ name, phone }),
    onSuccess: (res) => {
      if (accessToken) setAuth(res.data.data, accessToken)
      qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('account.profileUpdated'), 'success')
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const addAddress = useMutation({
    mutationFn: () => authApi.addAddress({ ...address, isDefault: makeDefault || !hasAddresses }),
    onSuccess: (res) => {
      if (accessToken) setAuth(res.data.data, accessToken)
      qc.invalidateQueries({ queryKey: ['me'] })
      setAddress(emptyAddress)
      setMakeDefault(false)
      toast(t('account.addressAdded'), 'success')
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const removeAddress = useMutation({
    mutationFn: (id: string) => authApi.deleteAddress(id),
    onSuccess: (res) => {
      if (accessToken) setAuth(res.data.data, accessToken)
      qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('account.addressRemoved'), 'success')
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const changePassword = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      logout()
      toast(t('account.passwordChanged'), 'success')
      navigate('/login', { replace: true })
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  if (me.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" />
      </div>
    )
  }

  if (me.isError) {
    return (
      <Container className="pt-5 pb-8 sm:pb-10">
        <QueryErrorState
          title={t('account.loadError')}
          description={t('account.loadErrorBody')}
          onRetry={() => me.refetch()}
        />
      </Container>
    )
  }

  const addressFields = [
    ['label', t('account.label')],
    ['fullName', t('checkout.fullName')],
    ['line1', t('checkout.address')],
    ['city', t('checkout.city')],
    ['phone', t('ui.phone')],
  ] as const

  return (
    <>
      <AccountHeader title={t('account.settingsHeading')} back={{ to: '/account', label: t('orders.backToAccount') }} />
      <Container className="py-8 sm:py-10">
      <form
        className={`${surfaceCard} max-w-lg space-y-4 p-6`}
        onSubmit={(e) => {
          e.preventDefault()
          saveProfile.mutate()
        }}
      >
        <h2 className="font-display text-lg font-semibold">{t('account.profile')}</h2>
        <Input label={t('ui.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label={t('ui.email')} value={me.data?.email || ''} disabled />
        <Input label={t('ui.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" />
        <Button type="submit" className="rounded-full" loading={saveProfile.isPending}>
          {t('account.saveProfile')}
        </Button>
      </form>

      {passwordByOwner ? (
        <div className={`${surfaceCard} mt-8 max-w-lg space-y-2 p-6`}>
          <h2 className="font-display text-lg font-semibold">{t('account.changePassword')}</h2>
          <p className="text-sm text-[var(--fg-muted)]">{t('account.passwordByOwner')}</p>
        </div>
      ) : (
      <form
        className={`${surfaceCard} mt-8 max-w-lg space-y-4 p-6`}
        onSubmit={(e) => {
          e.preventDefault()
          if (newPassword !== confirmPassword) {
            toast(t('account.passwordMismatch'), 'error')
            return
          }
          changePassword.mutate()
        }}
      >
        <h2 className="font-display text-lg font-semibold">{t('account.changePassword')}</h2>
        <Input
          label={t('account.currentPassword')}
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <Input
          label={t('account.newPassword')}
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          minLength={6}
          required
        />
        <Input
          label={t('account.confirmPassword')}
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
          minLength={6}
          required
        />
        <Button type="submit" className="rounded-full" loading={changePassword.isPending}>
          {t('account.changePasswordAction')}
        </Button>
      </form>
      )}

      <div className="mt-8 max-w-2xl">
        <h2 className="font-display text-lg font-semibold">{t('account.addresses')}</h2>
        <div className="mt-3 space-y-3">
          {me.data?.addresses?.map((a) => (
            <div
              key={a._id}
              className={`${surfaceCard} flex items-start justify-between gap-4 p-4 text-sm`}
            >
              <div>
                <p className="font-medium">
                  {a.label}{' '}
                  {a.isDefault ? (
                    <span className="text-[var(--brand-text)]">({t('account.default')})</span>
                  ) : null}
                </p>
                <p className="text-[var(--fg-muted)]">
                  {a.fullName} · {a.line1}, {a.city}
                </p>
              </div>
              {a._id ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setRemoveAddressId(a._id!)}
                  loading={removeAddress.isPending && removeAddress.variables === a._id}
                >
                  {t('ui.remove')}
                </Button>
              ) : null}
            </div>
          ))}
        </div>

        <form
          className={`${surfaceCard} mt-6 grid gap-3 p-6 sm:grid-cols-2`}
          onSubmit={(e) => {
            e.preventDefault()
            addAddress.mutate()
          }}
        >
          <h3 className="font-display font-semibold sm:col-span-2">{t('account.addAddress')}</h3>
          {addressFields.map(([key, label]) => (
            <Input
              key={key}
              label={label}
              value={address[key] || ''}
              onChange={(e) => setAddress((prev) => ({ ...prev, [key]: e.target.value }))}
              required
              {...(key === 'phone' ? { type: 'tel', inputMode: 'tel' as const, autoComplete: 'tel', dir: 'ltr' } : {})}
            />
          ))}
          {hasAddresses ? (
            <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="size-4 accent-[var(--brand)]" />
              {t('account.makeDefault')}
            </label>
          ) : null}
          <div className="sm:col-span-2">
            <Button type="submit" className="rounded-full" loading={addAddress.isPending}>
              {t('account.addAddress')}
            </Button>
          </div>
        </form>
      </div>

      <WholesaleAccount className="mt-8" />
      </Container>
      <ConfirmDialog
        open={Boolean(removeAddressId)}
        title={t('account.removeAddressTitle')}
        description={t('account.removeAddressBody')}
        confirmLabel={t('ui.remove')}
        loading={removeAddress.isPending}
        onClose={() => setRemoveAddressId(null)}
        onConfirm={() => {
          if (removeAddressId) {
            removeAddress.mutate(removeAddressId, {
              onSuccess: () => setRemoveAddressId(null),
            })
          }
        }}
      />
    </>
  )
}
