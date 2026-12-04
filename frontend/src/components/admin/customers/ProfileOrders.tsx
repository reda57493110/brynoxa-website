import { Link } from 'react-router-dom'
import { ReturnRefundButton } from '@/components/admin/ReturnRefundButton'
import { ORDER_ORIGIN_LABEL, originOf } from '@/lib/orderOrigin'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/format'
import { orderStatusLabel, orderStatusVariant } from '@/lib/admin'
import type { CustomerMetrics, CustomerProfile } from '@/types'
import { Section, StatCard } from './shared'
import { money } from './utils'
import { useAdminT } from '@/store/adminLangStore'
import { at, type AdminKey } from '@/i18n/admin'
import type { OrderOrigin } from '@/lib/orderOrigin'

/** Where the order came from, in the admin language (brand names stay as they are). */
const originText = (o: OrderOrigin) =>
  o === 'phone' || o === 'store' || o === 'other' ? at(`cust.origin.${o}` as AdminKey) : ORDER_ORIGIN_LABEL[o]
const channelText = (c: string) => (c === 'retail' || c === 'wholesale' ? at(`cust.type.${c}` as AdminKey) : c)
const depositText = (s: string) => (s === 'received' ? at('ppl.dep.received') : s === 'pending' ? at('ppl.dep.pending') : s)

const th = 'px-3 py-2.5 font-medium'
const td = 'px-3 py-2.5'

function dateOr(v: string | null) {
  return v ? formatDate(v) : '—'
}

/** Delivered orders not fully refunded yet can be returned and refunded from here. */
const canReturn = (ord: { orderStatus: string; fullyRefunded?: boolean; completed?: unknown }) =>
  ['delivered', 'partially_returned', 'return_requested'].includes(ord.orderStatus) && !ord.fullyRefunded

export function ProfileOrders({
  profile,
  metrics,
  lifetime,
}: {
  profile: CustomerProfile
  metrics: CustomerMetrics
  lifetime: CustomerMetrics | null
}) {
  const tr = useAdminT()
  const o = metrics.orders
  const s = metrics.sales
  const life = (fn: (m: CustomerMetrics) => string) => (lifetime ? tr('ppl.allTimeValue', { value: fn(lifetime) }) : undefined)

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        <StatCard label={tr('ppl.col.orders')} value={o.total} hint={life((m) => String(m.orders.total))} />
        <StatCard label={tr('ppl.pr.completed')} value={o.completed} hint={life((m) => String(m.orders.completed))} />
        <StatCard label={tr('ppl.ord.open')} value={o.open} />
        <StatCard label={tr('ppl.ord.cancelled')} value={o.cancelled} />
        <StatCard
          label={tr('ppl.pay.refunded')}
          value={o.refunded}
          hint={o.partiallyRefunded ? tr('ppl.ord.partial', { count: o.partiallyRefunded }) : undefined}
        />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        <StatCard label={tr('ppl.ord.value')} value={money(s.totalOrderValue)} hint={life((m) => money(m.sales.totalOrderValue))} />
        <StatCard
          label={tr('ppl.ord.sales')}
          value={money(s.completedOrderValue)}
          hint={life((m) => money(m.sales.completedOrderValue))}
        />
        <StatCard label={tr('cust.avgOrder')} value={money(s.averageOrderValue)} hint={life((m) => money(m.sales.averageOrderValue))} />
        <StatCard label={tr('cust.th.firstOrder')} value={dateOr(metrics.dates.firstOrder)} />
        <StatCard label={tr('cust.lastOrder')} value={dateOr(metrics.dates.lastOrder)} />
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Section title={tr('ppl.ord.topProducts')}>
          {profile.topProducts.length ? (
            <>
              {/* Phones: one line per product */}
              <ul className="-mx-4 divide-y divide-[var(--border)] text-sm sm:hidden">
                {profile.topProducts.map((p) => (
                  <li key={p.productId} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="min-w-0 flex-1">
                      {p.slug ? (
                        <Link to={`/product/${p.slug}`} className="block truncate hover:text-[var(--brand-text)]">
                          {p.name}
                        </Link>
                      ) : (
                        <span className="block truncate">{p.name}</span>
                      )}
                      <span className="text-xs text-[var(--fg-muted)]">
                        {tr('ppl.ord.units', { count: p.qty })} · {p.orders === 1 ? tr('ppl.ord.oneOrder') : tr('ppl.ord.nOrders', { count: p.orders })}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">{money(p.spent)}</span>
                  </li>
                ))}
              </ul>
            <div className="-mx-4 hidden overflow-x-auto sm:-mx-5 sm:block">
              <table className="w-full min-w-[420px] text-start text-sm">
                <thead className="text-xs text-[var(--fg-muted)]">
                  <tr>
                    <th className={th}>{tr('ppl.ord.product')}</th>
                    <th className={`${th} text-end`}>{tr('ppl.ord.qty')}</th>
                    <th className={`${th} text-end`}>{tr('ppl.col.orders')}</th>
                    <th className={`${th} text-end`}>{tr('ppl.ord.spent')}</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.topProducts.map((p) => (
                    <tr key={p.productId} className="border-t border-[var(--border)]">
                      <td className={`${td} max-w-[14rem]`}>
                        {p.slug ? (
                          <Link to={`/product/${p.slug}`} className="block truncate hover:text-[var(--brand-text)]">
                            {p.name}
                          </Link>
                        ) : (
                          <span className="block truncate">{p.name}</span>
                        )}
                      </td>
                      <td className={`${td} text-end`}>{p.qty}</td>
                      <td className={`${td} text-end`}>{p.orders}</td>
                      <td className={`${td} text-end whitespace-nowrap`}>{money(p.spent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="text-sm text-[var(--fg-muted)]">{tr('ppl.ord.noPurchases')}</p>
          )}
        </Section>
        <Section title={tr('ppl.ord.categories')}>
          {profile.categories.length ? (
            <div className="-mx-4 overflow-x-auto sm:-mx-5">
              <table className="w-full text-start text-sm">
                <thead className="text-xs text-[var(--fg-muted)]">
                  <tr>
                    <th className={th}>{tr('ppl.ord.category')}</th>
                    <th className={`${th} text-end`}>{tr('ppl.ord.qty')}</th>
                    <th className={`${th} text-end`}>{tr('ppl.ord.spent')}</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.categories.map((c) => (
                    <tr key={c.name} className="border-t border-[var(--border)]">
                      <td className={td}>{c.name}</td>
                      <td className={`${td} text-end`}>{c.qty}</td>
                      <td className={`${td} text-end whitespace-nowrap`}>{money(c.spent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-[var(--fg-muted)]">{tr('ppl.ord.noPurchases')}</p>
          )}
        </Section>
      </div>

      <Section title={tr('ppl.ord.orders', { count: profile.orders.length })}>
        {profile.orders.length ? (
          <>
            {/* Phones: one card per order with what matters most */}
            <ul className="-mx-4 divide-y divide-[var(--border)] text-sm sm:hidden">
              {profile.orders.map((ord) => (
                <li key={ord._id}>
                  <Link to={`/admin/orders/${ord._id}`} className="block px-4 py-3 transition hover:bg-[var(--bg-muted)]">
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">#{ord.orderNumber}</span>
                        <span className="text-xs text-[var(--fg-muted)]">
                          {formatDate(ord.createdAt)} · {ord.items === 1 ? tr('ppl.ord.oneItem') : tr('ppl.ord.nItems', { count: ord.items })}
                          {originOf(ord) !== 'website' ? ` · ${originText(originOf(ord))}` : ''}
                          {ord.channel === 'wholesale' ? ` · ${channelText('wholesale').toLowerCase()}${ord.tierName ? ` (${ord.tierName})` : ''}` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 text-end">
                        <span className="block font-semibold tabular-nums">{money(ord.total)}</span>
                        <Badge variant={orderStatusVariant(ord.orderStatus)}>{orderStatusLabel(ord.orderStatus)}</Badge>
                      </span>
                    </span>
                    {ord.discount || ord.deposit || ord.refunded ? (
                      <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--fg-muted)]">
                        {ord.discount ? <span>{tr('ppl.ord.discount')} {money(ord.discount)}</span> : null}
                        {ord.deposit ? (
                          <span>
                            {tr('ppl.ord.deposit')} {money(ord.deposit.amount)} · {depositText(ord.deposit.status)}
                          </span>
                        ) : null}
                        {ord.refunded ? (
                          <span className="text-[var(--danger)]">
                            {tr('ppl.pay.refunded')} {money(ord.refunded)}
                            {ord.fullyRefunded ? ` (${tr('ppl.ord.full')})` : ''}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </Link>
                  {canReturn(ord) ? (
                    <div className="px-4 pb-3">
                      <ReturnRefundButton orderId={ord._id} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          <div className="-mx-4 hidden overflow-x-auto sm:-mx-5 sm:block">
            <table className="w-full min-w-[960px] text-start text-sm">
              <thead className="text-xs text-[var(--fg-muted)]">
                <tr>
                  <th className={th}>{tr('common.order')}</th>
                  <th className={th}>{tr('common.date')}</th>
                  <th className={th}>{tr('common.status')}</th>
                  <th className={th}>{tr('ppl.ord.channel')}</th>
                  <th className={`${th} text-end`}>{tr('ppl.ord.items')}</th>
                  <th className={`${th} text-end`}>{tr('common.total')}</th>
                  <th className={`${th} text-end`}>{tr('ppl.ord.discount')}</th>
                  <th className={th}>{tr('ppl.ord.deposit')}</th>
                  <th className={`${th} text-end`}>{tr('ppl.pay.refunded')}</th>
                  <th className={th}>{tr('ppl.pr.completed')}</th>
                  <th className={th}>
                    <span className="sr-only">{tr('cust.th.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {profile.orders.map((ord) => (
                  <tr key={ord._id} className="border-t border-[var(--border)]">
                    <td className={td}>
                      <Link to={`/admin/orders/${ord._id}`} className="font-medium hover:text-[var(--brand-text)]">
                        #{ord.orderNumber}
                      </Link>
                      {originOf(ord) !== 'website' ? (
                        <span className="ms-1.5 rounded-full bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] px-1.5 py-px text-[10px] font-medium text-[var(--brand-text)]">
                          {originText(originOf(ord))}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{formatDate(ord.createdAt)}</td>
                    <td className={td}>
                      <Badge variant={orderStatusVariant(ord.orderStatus)}>{orderStatusLabel(ord.orderStatus)}</Badge>
                    </td>
                    <td className={`${td} capitalize`}>
                      {channelText(ord.channel)}
                      {ord.tierName ? <span className="block text-xs text-[var(--fg-muted)]">{ord.tierName}</span> : null}
                    </td>
                    <td className={`${td} text-end`}>{ord.items}</td>
                    <td className={`${td} text-end whitespace-nowrap`}>{money(ord.total)}</td>
                    <td className={`${td} text-end whitespace-nowrap`}>{ord.discount ? money(ord.discount) : '—'}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {ord.deposit ? (
                        <>
                          {money(ord.deposit.amount)}{' '}
                          <Badge variant={ord.deposit.status === 'received' ? 'success' : 'warning'}>
                            {depositText(ord.deposit.status)}
                          </Badge>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`${td} text-end whitespace-nowrap`}>
                      {ord.refunded ? (
                        <span className="text-[var(--danger)]">
                          {money(ord.refunded)}
                          {ord.fullyRefunded ? ` (${tr('ppl.ord.full')})` : ''}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={td}>
                      <Badge variant={ord.completed ? 'success' : 'muted'}>{ord.completed ? tr('ppl.yes') : tr('ppl.no')}</Badge>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {canReturn(ord) ? <ReturnRefundButton orderId={ord._id} /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('ppl.noOrders')}</p>
        )}
      </Section>
    </div>
  )
}
