import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { productsApi } from '@/api/productsApi'
import { ProductCard } from '@/components/product/ProductCard'
import { Container } from '@/components/ui/Container'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useT } from '@/hooks/useT'
import { useSeo } from '@/hooks/useSeo'
import { searchSteps, wordsFromPath } from '@/lib/notFoundWords'

const SHOWN = 4
/** Unknown address: a real "not found" page (kept out of Google), with products to carry on shopping. */
export function NotFound() {
  const t = useT()
  useSeo({ title: t('notFound.title'), description: t('notFound.body'), noIndex: true })
  const { pathname } = useLocation()
  const words = wordsFromPath(pathname)

  // Products matching the old address first, otherwise the shop's best sellers (same list as the home page)
  const guessed = useQuery({
    queryKey: ['products', 'not-found', words],
    // The search needs every word: "razer headset old" finds nothing, so try "razer headset", then "razer"
    queryFn: async () => {
      for (const q of searchSteps(words)) {
        const found = (await productsApi.list({ q, inStock: true, limit: SHOWN })).data.data
        if (found.length) return found
      }
      return []
    },
    enabled: words.length > 0,
    staleTime: 5 * 60_000,
  })
  const popular = useQuery({
    queryKey: ['products', 'home-best'],
    queryFn: async () => (await productsApi.list({ sort: 'popular', inStock: true, limit: 10 })).data.data,
    enabled: !words || guessed.isError || (guessed.isSuccess && guessed.data.length === 0),
    staleTime: 5 * 60_000,
  })
  const matched = (guessed.data?.length ?? 0) > 0
  const items = (matched ? guessed.data : popular.data)?.slice(0, SHOWN) ?? []

  return (
    <Container className="py-12 sm:py-16">
      <div className="flex flex-col items-center text-center">
        <span className="grid size-16 place-items-center rounded-full bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] text-[var(--brand-text)]">
          <SiteIcon name="search" size={28} />
        </span>
        <p className="mt-5 font-display text-5xl font-bold text-[var(--brand-text)]">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">{t('notFound.heading')}</h1>
        <p className="mt-2 max-w-md text-sm text-[var(--fg-muted)] sm:text-base">{t('notFound.body')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            to="/shop"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-fg)] shadow-glow"
          >
            {t('notFound.shop')}
            <SiteIcon name="arrow-right" size={15} className="rtl:rotate-180" />
          </Link>
          <Link
            to="/"
            className="inline-flex h-11 items-center rounded-full border border-[var(--border)] px-5 text-sm font-medium hover:border-[var(--brand)]"
          >
            {t('notFound.home')}
          </Link>
        </div>
      </div>

      {items.length ? (
        <section aria-labelledby="not-found-products" className="mt-12 sm:mt-16">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
            <h2 id="not-found-products" className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              {matched ? t('notFound.maybe') : t('notFound.popular')}
            </h2>
            <Link
              to={matched ? `/search?q=${encodeURIComponent(words)}` : '/shop'}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] px-4 text-sm font-medium transition hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
            >
              {t('common.viewAll')}
              <SiteIcon name="arrow-right" size={14} className="rtl:rotate-180" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {items.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </Container>
  )
}
