import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { authApi } from '@/api/authApi'
import { getErrorMessage } from '@/api/client'
import { Spinner } from '@/components/ui/Spinner'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useT } from '@/hooks/useT'
import { brandName } from '@/lib/brand'

export function VerifyEmail() {
  const t = useT()
  usePageTitle(`${t('auth.verifyEmail')} — ${brandName()}`)
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    const token = params.get('token') || ''
    // Remove the key from the address once read (history, analytics)
    if (token) window.history.replaceState(window.history.state, '', window.location.pathname)
    if (!token) {
      setError(t('auth.linkInvalid'))
      setStatus('error')
      return
    }
    void authApi
      .verifyEmail(token)
      .then(() => setStatus('success'))
      .catch((err) => {
        setError(getErrorMessage(err))
        setStatus('error')
      })
  }, [params, t])

  return (
    <div className="text-center">
      <p className="kicker">{t('auth.verifyEmail')}</p>
      {status === 'loading' ? (
        <p className="mt-4 flex items-center justify-center gap-2 text-sm text-[var(--fg-muted)]" role="status">
          <Spinner size="sm" /> {t('auth.checkingLink')}
        </p>
      ) : null}
      {status === 'success' ? (
        <>
          <h1 className="mt-2 font-display text-2xl font-semibold">{t('auth.verificationSuccess')}</h1>
          <Link to="/login" className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-fg)] transition hover:brightness-110">
            {t('common.signIn')}
          </Link>
        </>
      ) : null}
      {status === 'error' ? (
        <>
          <p className="mt-4 text-sm text-[var(--danger)]" role="alert">{error}</p>
          <Link to="/login" className="mt-6 inline-flex h-11 items-center justify-center rounded-full border border-[var(--border)] px-5 text-sm transition hover:border-[var(--brand)] hover:text-[var(--brand-text)]">
            {t('auth.mfaBack')}
          </Link>
        </>
      ) : null}
    </div>
  )
}
