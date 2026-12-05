/** Checkout order summary: the list of cart products (photo, quantity, name, condition, line price). Used by pages/store/Checkout.tsx. */
import { Link } from 'react-router-dom'
import { SafeImage } from '@/components/ui/SafeImage'
import { ConditionBadge } from '@/components/product/ConditionBadge'
import { imageFit, sizedImageUrl } from '@/lib/image'
import { formatCurrency } from '@/lib/format'
import { isPreOwned } from '@/lib/condition'
import { cn } from '@/lib/cn'
import type { CartItem } from '@/store/cartStore'
import type { Product } from '@/types'

type Props = {
  items: CartItem[]
  products: Product[] | undefined
  /** Today's list price of each cart line (from the page's chargedLines) */
  lines: { item: CartItem; list: number }[]
}

export function CheckoutSummaryItems({ items, products, lines }: Props) {
  return (
    <ul className="space-y-3">
      {items.map((i) => {
        const condition =
          products?.find((p) => p._id === i.productId)?.condition ?? i.condition
        const fit = imageFit(i.image)
        return (
          <li key={i.productId} className="flex items-center gap-3">
            <span className="relative shrink-0">
              <span
                className={cn(
                  'block h-14 w-14 overflow-hidden rounded-xl border border-[var(--border)]',
                  fit === 'contain' ? 'bg-white' : 'bg-[var(--bg-muted)]'
                )}
              >
                {i.image ? (
                  <SafeImage
                    src={sizedImageUrl(i.image, 160)}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={cn(
                      'h-full w-full',
                      fit === 'contain' ? 'object-contain p-1 mix-blend-multiply' : 'object-cover'
                    )}
                  />
                ) : null}
              </span>
              <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--brand)] px-1 text-[10px] font-bold tabular-nums text-[var(--brand-fg)]">
                {i.qty}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <Link
                to={`/product/${i.slug}`}
                className="line-clamp-2 text-sm font-medium leading-snug hover:text-[var(--brand-text)]"
              >
                {i.name}
              </Link>
              {isPreOwned(condition) ? (
                <ConditionBadge condition={condition} size="sm" className="mt-1" />
              ) : null}
            </span>
            <span className="shrink-0 text-sm font-medium tabular-nums">
              {formatCurrency(
                (lines.find((l) => l.item.productId === i.productId)?.list ?? i.price) *
                  i.qty
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
