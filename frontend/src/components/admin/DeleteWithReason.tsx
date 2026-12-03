import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { Textarea } from '@/components/ui/Textarea'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'

export type StockOutcome = 'fine' | 'issue' | 'lost'
export type DeletePayload = { reason: string; stock?: Record<string, StockOutcome> }

/**
 * Delete window for orders, customers and products: the person must write why (kept in Team
 * history with their name and what was deleted). `children`: extra choices above the reason.
 */
export function DeleteWithReason({
  open,
  title,
  description,
  confirmLabel,
  loading,
  onClose,
  onConfirm,
  children,
  ready = true,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  loading?: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
  children?: ReactNode
  ready?: boolean
}) {
  const tr = useAdminT()
  const [reason, setReason] = useState('')
  useEffect(() => {
    if (!open) setReason('')
  }, [open])
  const ok = reason.trim().length >= 3 && ready
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <p className="text-sm text-[var(--fg-muted)]">{description}</p>
        {children}
        <div>
          <Textarea label={tr('del.reason')} placeholder={tr('del.reasonPh')} value={reason} rows={2} maxLength={500} onChange={(e) => setReason(e.target.value)} autoFocus />
          <p className="mt-1 text-xs text-[var(--fg-muted)]">{tr('del.reasonHint')}</p>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tr('del.cancel')}
          </Button>
          <Button variant="danger" disabled={!ok} loading={loading} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

const CHOICES: { id: StockOutcome; key: 'del.fine' | 'del.issue' | 'del.lost' }[] = [
  { id: 'fine', key: 'del.fine' },
  { id: 'issue', key: 'del.issue' },
  { id: 'lost', key: 'del.lost' },
]

/**
 * Deleting an order: the reason, and for each product what happens to its stock — fine (back in
 * stock, as if nothing happened), has an issue (defective in Inventory), or did not come back.
 * Goods still in the shop can only be fine or have an issue; an order that never took stock asks
 * nothing. Server: orderStock.service settleDeletedOrderStock.
 */
export function DeleteOrderDialog({
  orderId,
  title,
  description,
  confirmLabel,
  loading,
  onClose,
  onConfirm,
}: {
  orderId: string | null
  title: string
  description: string
  confirmLabel: string
  loading?: boolean
  onClose: () => void
  onConfirm: (payload: DeletePayload) => void
}) {
  const tr = useAdminT()
  const order = useQuery({
    queryKey: ['admin-order', orderId, 'delete'],
    queryFn: async () => (await adminApi.orders.get(orderId!)).data.data,
    enabled: Boolean(orderId),
  })
  const [stock, setStock] = useState<Record<string, StockOutcome>>({})
  useEffect(() => setStock({}), [orderId])
  const o = order.data
  const state = !o ? 'loading' : o.stockDispatched ? 'out' : o.stockReserved ? 'shop' : 'none'
  const lines = (o?.items ?? [])
    .map((it) => {
      const pid = typeof it.product === 'string' ? it.product : String((it.product as { _id?: string })?._id ?? '')
      const left = state === 'out' ? it.qty - (it.returnedQty ?? 0) : it.qty
      return { pid, name: it.name, qty: it.qty, left }
    })
    .filter((l) => l.pid)

  return (
    <DeleteWithReason
      open={Boolean(orderId)}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      loading={loading}
      ready={state !== 'loading'}
      onClose={onClose}
      onConfirm={(reason) => {
        const choice: Record<string, StockOutcome> = {}
        if (state === 'out' || state === 'shop') for (const l of lines) if (l.left > 0) choice[l.pid] = stock[l.pid] ?? 'fine'
        onConfirm({ reason, ...(Object.keys(choice).length ? { stock: choice } : {}) })
      }}
    >
      {state === 'loading' ? (
        <div className="flex justify-center py-3">
          <Spinner />
        </div>
      ) : state === 'none' ? (
        <p className="rounded-xl bg-[var(--bg-muted)]/50 p-3 text-sm text-[var(--fg-muted)]">{tr('del.noStock')}</p>
      ) : (
        <div>
          <p className="text-sm font-semibold">{tr('del.stockTitle')}</p>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{tr(state === 'out' ? 'del.stockOut' : 'del.stockShop')}</p>
          <ul className="mt-2 space-y-2">
            {lines.map((l) => (
              <li key={l.pid} className="rounded-xl border border-[var(--border)] p-2.5">
                <p className="text-sm font-medium">
                  {l.name} <span className="text-[var(--fg-muted)]">× {l.left}</span>
                  {l.left < l.qty ? <span className="ms-1.5 text-xs text-[var(--fg-muted)]">({tr('del.returned', { count: l.qty - l.left })})</span> : null}
                </p>
                {l.left > 0 ? (
                  <div role="radiogroup" aria-label={l.name} className="mt-2 flex flex-wrap gap-1.5">
                    {CHOICES.filter((c) => state === 'out' || c.id !== 'lost').map((c) => {
                      const on = (stock[l.pid] ?? 'fine') === c.id
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setStock((s) => ({ ...s, [l.pid]: c.id }))}
                          className={cn(
                            'h-8 rounded-full border px-3 text-xs font-medium transition',
                            on
                              ? c.id === 'fine'
                                ? 'border-transparent bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[var(--success)]'
                                : c.id === 'issue'
                                  ? 'border-transparent bg-[color-mix(in_srgb,var(--warning)_18%,transparent)] text-[var(--warning)]'
                                  : 'border-transparent bg-[var(--bg-muted)] text-[var(--fg)]'
                              : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                          )}
                        >
                          {tr(c.key)}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </DeleteWithReason>
  )
}
