import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { contactApi } from '@/api/contactApi'
import { Container } from '@/components/ui/Container'
import { Spinner } from '@/components/ui/Spinner'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useT } from '@/hooks/useT'

/**
 * /unsubscribe?id=…&t=… — the link at the bottom of every newsletter email. Unsubscribes at once
 * (the link is signed by the server, no login needed) and says so.
 */
export function Unsubscribe() {
  const t = useT()
  usePageTitle(t('contact.unsubTitle'), { noIndex: true })
  const [params] = useSearchParams()
  const id = params.get('id') || ''
  const token = params.get('t') || ''
  // A query, not a mutation: asked once, and its answer survives React's double mount
  // (unsubscribing twice is harmless)
  const run = useQuery({
    queryKey: ['newsletter-unsubscribe', id, token],
    queryFn: async () => (await contactApi.unsubscribe(id, token)).data.data,
    enabled: Boolean(id && token),
    retry: false,
    staleTime: Infinity,
  })

  const bad = !id || !token || run.isError
  return (
    <Container className="py-14 sm:py-20">
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 text-center sm:p-8">
        <h1 className="text-xl font-bold">{t('contact.unsubTitle')}</h1>
        {bad ? (
          <p className="mt-3 text-sm text-[var(--fg-muted)]">{t('contact.unsubBad')}</p>
        ) : run.isSuccess ? (
          <>
            <SiteIcon name="check" size={28} className="mx-auto mt-4 text-[var(--success)]" />
            <p className="mt-3 text-sm">{t('contact.unsubDone')}</p>
            <p className="mt-2 text-xs text-[var(--fg-muted)]">{t('contact.unsubAgain')}</p>
          </>
        ) : (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-[var(--fg-muted)]">
            <Spinner size="sm" /> {t('contact.unsubWorking')}
          </p>
        )}
        <Link to="/shop" className="mt-6 inline-block text-sm font-semibold text-[var(--brand-text)] hover:underline">
          {t('contact.unsubShop')}
        </Link>
      </div>
    </Container>
  )
}
