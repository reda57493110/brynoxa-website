import { useState, type FormEvent } from 'react'
import { GoogleSignIn } from '@/components/auth/GoogleSignIn'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authApi } from '@/api/authApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { LegalConsent } from '@/components/legal/LegalConsent'
import { BusinessTypePicker } from '@/components/account/WholesaleAccount'
import { useAuthStore } from '@/store/authStore'
import { toast } from '@/store/toastStore'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useT } from '@/hooks/useT'

export function Register() {
  const t = useT()
  usePageTitle(t('auth.titleRegister'))
  const navigate = useNavigate()
  // Back to the page that sent the visitor here (an order confirmation, a page needing an account…)
  const location = useLocation()
  const fromState = (location.state as { from?: string } | null)?.from
  const after = fromState && fromState.startsWith('/') && !fromState.startsWith('//') && !/^\/(login|register|admin)/.test(fromState) ? fromState : '/'
  const setAuth = useAuthStore((s) => s.setAuth)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState('')
  // "I am registering for a company": the account works at once, the owner approves the company
  const [asBusiness, setAsBusiness] = useState(false)
  const [businessType, setBusinessType] = useState<'business' | 'wholesale'>('business')
  const [companyName, setCompanyName] = useState('')
  const [ice, setIce] = useState('')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedPhone = phone.trim()

    if (trimmedName.length < 2) {
      setFormError(t('auth.nameTooShort'))
      return
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError(t('auth.emailInvalid'))
      return
    }
    if (asBusiness && companyName.trim().length < 2) {
      setFormError(t('contact.errCompany'))
      return
    }
    if (password.length < 6) {
      setFormError(t('auth.passwordTooShort'))
      return
    }

    setLoading(true)
    try {
      const res = await authApi.register({
        name: trimmedName,
        email: trimmedEmail,
        password,
        phone: trimmedPhone || undefined,
        ...(asBusiness
          ? { business: { customerType: businessType, companyName: companyName.trim(), ...(ice.trim() ? { taxId: ice.trim() } : {}), ...(trimmedPhone ? { phone: trimmedPhone } : {}) } }
          : {}),
      })
      const payload = res.data?.data
      if (payload?.verificationRequired) {
        toast.success(t('auth.verificationSent'))
        navigate('/login', { replace: true })
        return
      }
      if (!payload?.user || !payload.accessToken) {
        throw new Error(t('auth.registerFailed'))
      }
      setAuth(payload.user, payload.accessToken)
      toast.success(t(asBusiness ? 'wholesale.registerPending' : 'auth.registerSuccess'))
      navigate(asBusiness ? '/account' : after, { replace: true })
    } catch (err) {
      const message = getErrorMessage(err, t('auth.registerFailed'))
      setFormError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <p className="kicker">{t('auth.kicker')}</p>
      <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight">{t('auth.registerTitle')}</h1>
      <p className="mt-1 text-sm text-[var(--fg-muted)]">{t('auth.registerBody')}</p>
      <div className="mt-6">
        <GoogleSignIn
          onSignedIn={() => {
            // Google may sign in an existing account too: a welcome that fits both
            toast.success(t('auth.welcome'))
            navigate(after, { replace: true })
          }}
        />
      </div>
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        <Input
          label={t('ui.name')}
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (formError) setFormError('')
          }}
          required
        />
        <Input
          label={t('ui.email')}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (formError) setFormError('')
          }}
          required
        />
        <Input
          label={t('ui.phone')}
          name="phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Input
          label={t('ui.password')}
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            if (formError) setFormError('')
          }}
          required
          minLength={6}
        />
        <div className="rounded-2xl border border-[var(--border)] p-3.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={asBusiness} onChange={(e) => setAsBusiness(e.target.checked)} className="size-4 accent-[var(--brand)]" />
            {t('wholesale.registerAsBusiness')}
          </label>
          {asBusiness ? (
            <div className="mt-3 space-y-3">
              <BusinessTypePicker value={businessType} onChange={setBusinessType} />
              <Input label={t('wholesale.companyName')} name="organization" autoComplete="organization" value={companyName} maxLength={120} onChange={(e) => setCompanyName(e.target.value)} required />
              <Input label={t('wholesale.ice')} name="ice" dir="ltr" inputMode="numeric" value={ice} maxLength={60} onChange={(e) => setIce(e.target.value)} />
              <p className="text-xs text-[var(--fg-muted)]">{t('wholesale.registerBusinessHint')}</p>
            </div>
          ) : null}
        </div>
        {formError ? (
          <p className="rounded-xl border border-[var(--danger)]/40 bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3.5 py-2.5 text-sm text-[var(--danger)]" role="alert">
            {formError}
          </p>
        ) : null}
        <Button type="submit" className="w-full rounded-full" loading={loading}>
          {t('auth.createAccount')}
        </Button>
        <LegalConsent action="register" className="text-center" />
      </form>
      <p className="mt-6 text-center text-sm text-[var(--fg-muted)]">
        {t('auth.hasAccount')}{' '}
        <Link to="/login" className="font-medium text-[var(--brand-text)]">
          {t('common.signIn')}
        </Link>
      </p>
    </div>
  )
}
