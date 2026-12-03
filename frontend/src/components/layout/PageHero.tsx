import type { ReactNode } from 'react'
import { Container } from '@/components/ui/Container'
import { cn } from '@/lib/cn'
import { PageBand, PageCrumbs } from './PageBand'

/**
 * The top of the shop's other pages (cart, checkout, compare, legal, order confirmation), in the
 * home / shop / setups look: the path Home › page, then the Brynoxa band (dark; white in light
 * mode) with the title, the line under it and the buttons. Same band as Services or Contact.
 * `compact`: the shopping steps (cart, checkout, compare) — the path and one slim line (title,
 * text, buttons on the side), so the products show at once instead of a big band.
 */
export function PageHero({
  kicker,
  title,
  description,
  children,
  titleId = 'page-heading',
  crumb,
  className,
  compact,
}: {
  /** Small heading above the title (leave it out when it would only repeat the title) */
  kicker?: ReactNode
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  titleId?: string
  /** The page's name in the path (the title when it is text) */
  crumb?: string
  className?: string
  compact?: boolean
}) {
  // No small label above the title: it only repeated the page name (the title says it once)
  void kicker
  const label = crumb ?? (typeof title === 'string' ? title : '')
  if (compact) {
    return (
      <div className={cn('pt-2 sm:pt-4', className)}>
        <Container>
          <PageCrumbs items={[{ label }]} />
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] pb-3 sm:pb-4">
            <div className="min-w-0">
              <h1 id={titleId} className="font-display text-2xl font-black uppercase leading-none tracking-tight sm:text-3xl">
                {title}
              </h1>
              {description ? <div className="mt-1.5 text-sm text-[var(--fg-muted)]">{description}</div> : null}
            </div>
            {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
          </div>
        </Container>
      </div>
    )
  }
  return (
    <div className={cn('pt-2 sm:pt-4', className)}>
      <PageBand crumbs={[{ label }]} titleId={titleId} title={title} body={description}>
        {children}
      </PageBand>
    </div>
  )
}
