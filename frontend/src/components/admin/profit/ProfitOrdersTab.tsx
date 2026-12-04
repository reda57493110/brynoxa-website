/** Admin → Profit → Orders tab: each order's money and costs (cards on phones, a table from sm: up) with the per-order costs editor. Used by pages/admin/Profit.tsx. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Panel } from '@/components/admin/Panel'
import { dayLabel } from '@/lib/salesBuckets'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { ProfitOrderKind, ProfitOrderRow, ProfitReport } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { KIND_LABEL, KIND_TONE, money, parseAmount, signed } from './profitFormat'

function OrderCostsEditor({ row, onDone }: { row: ProfitOrderRow; onDone: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [delivery, setDelivery] = useState(row.deliveryIsDefault ? '' : String(row.delivery))
  const [other, setOther] = useState(row.other ? String(row.other) : '')
  const [note, setNote] = useState(row.note)
  const d = parseAmount(delivery)
  const o = parseAmount(other)
  const save = useMutation({
    mutationFn: () => adminApi.profit.setOrderCosts(row.id, { delivery: d ?? null, other: o ?? null, note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      toast.success(tr('money.ed.saved'))
      onDone()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
      <Input
        label={tr('money.ed.delivery')}
        inputMode="decimal"
        placeholder={tr(row.kind === 'failed' ? 'money.ed.defaultReturned' : 'money.ed.defaultDelivered')}
        value={delivery}
        onChange={(e) => setDelivery(e.target.value)}
        error={d === undefined ? tr('money.ed.min0') : undefined}
      />
      <Input
        label={tr('money.ed.other')}
        inputMode="decimal"
        placeholder="0"
        value={other}
        onChange={(e) => setOther(e.target.value)}
        error={o === undefined ? tr('money.ed.min0') : undefined}
      />
      <Input label={tr('money.ed.note')} placeholder={tr('money.ed.notePh')} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" className="h-11" loading={save.isPending} disabled={d === undefined || o === undefined} onClick={() => save.mutate()}>
          {tr('money.save')}
        </Button>
        <Button size="sm" variant="ghost" className="h-11" onClick={onDone}>
          {tr('money.close')}
        </Button>
      </div>
      <p className="text-[11px] text-[var(--fg-muted)] sm:col-span-4">{tr('money.ed.hint')}</p>
    </div>
  )
}

export function OrdersTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const [kind, setKind] = useState<ProfitOrderKind | 'all'>('all')
  const [editing, setEditing] = useState<string | null>(null)
  const counts = r.orders.reduce<Record<string, number>>((a, o) => ({ ...a, [o.kind]: (a[o.kind] ?? 0) + 1 }), {})
  const rows = kind === 'all' ? r.orders : r.orders.filter((o) => o.kind === kind)
  const filters = (['all', 'sale', 'failed', 'open', 'cancelled'] as const).filter((k) => k === 'all' || counts[k])

  return (
    <Panel
      title={tr('money.ord.title')}
      description={tr('money.ord.desc')}
      actions={
        <div className="flex flex-wrap gap-1">
          {filters.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                'h-8 rounded-full border px-3 text-xs font-medium',
                kind === k ? 'border-transparent bg-[var(--brand)] text-[var(--brand-fg)]' : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {k === 'all' ? tr('money.all') : KIND_LABEL[k]} {k === 'all' ? r.orders.length : counts[k]}
            </button>
          ))}
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.noOrders')}</p>
      ) : (
        <>
        {/* Phones: one card per order */}
        <ul className="-mx-3 divide-y divide-[var(--border)] sm:hidden">
          {rows.map((o) => (
            <OrderCard key={o.id} o={o} editing={editing === o.id} onEdit={() => setEditing(editing === o.id ? null : o.id)} onDone={() => setEditing(null)} />
          ))}
        </ul>
        <div className="-mx-3 hidden overflow-x-auto sm:-mx-5 sm:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-start text-xs text-[var(--fg-muted)]">
                <th className="px-3 py-2 font-medium sm:ps-5">{tr('money.col.order')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.moneyIn')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.products')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.delivery')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.fees')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.other')}</th>
                <th className="px-2 py-2 text-right font-medium">{tr('money.col.profit')}</th>
                <th className="px-3 py-2 sm:pe-5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <OrderRow key={o.id} o={o} editing={editing === o.id} onEdit={() => setEditing(editing === o.id ? null : o.id)} onDone={() => setEditing(null)} />
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </Panel>
  )
}

/** Phones: the same order as OrderRow, as a card (no sideways scrolling). */
function OrderCard({ o, editing, onEdit, onDone }: { o: ProfitOrderRow; editing: boolean; onEdit: () => void; onDone: () => void }) {
  const tr = useAdminT()
  const counted = o.kind !== 'open'
  const costs: [string, number, boolean?][] = [
    [tr('money.col.products'), o.productCost, o.missingCost],
    [tr('money.col.delivery'), o.delivery],
    [tr('money.col.fees'), o.fees],
    [tr('money.col.other'), o.other],
  ]
  return (
    <li className="px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/admin/orders/${o.id}`} className="font-medium text-[var(--brand-text)] hover:underline">
            {o.orderNumber}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
            <span className={cn('rounded-full px-1.5 py-px font-medium', KIND_TONE[o.kind])}>{KIND_LABEL[o.kind]}</span>
            <span>{dayLabel(o.day)}</span>
            {o.customer ? <span className="max-w-[9rem] truncate">· {o.customer}</span> : null}
          </div>
        </div>
        <div className="shrink-0 text-end">
          <p className={cn('font-semibold tabular-nums', counted && (o.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'))}>
            {counted ? signed(o.profit) : <span className="text-xs font-normal text-[var(--fg-muted)]">{tr('money.whenDelivered')}</span>}
          </p>
          <p className="text-[11px] text-[var(--fg-muted)] tabular-nums">{tr('money.inAmount', { amount: money(counted ? o.moneyIn : o.total) })}</p>
        </div>
      </div>
      {o.note ? <p className="mt-1 text-[11px] text-[var(--fg-muted)]">“{o.note}”</p> : null}
      <div className="mt-2 flex items-end justify-between gap-2">
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-4 sm:gap-1.5">
          {costs.map(([label, n, missing]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[var(--fg-muted)]">{label}</dt>
              <dd className={cn('tabular-nums', missing ? 'text-[var(--warning)]' : n ? 'text-[var(--danger)]' : 'text-[var(--fg-muted)]')}>
                {missing ? tr('money.noCost') : n ? `−${money(n)}` : '—'}
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={onEdit} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-xs hover:border-[var(--brand)]">
          <SiteIcon name="pencil" size={12} />
          {tr('money.costs')}
        </button>
      </div>
      {editing ? (
        <div className="mt-3 rounded-xl bg-[var(--bg-muted)]/40 p-3">
          <OrderCostsEditor row={o} onDone={onDone} />
        </div>
      ) : null}
    </li>
  )
}

function OrderRow({ o, editing, onEdit, onDone }: { o: ProfitOrderRow; editing: boolean; onEdit: () => void; onDone: () => void }) {
  const tr = useAdminT()
  const counted = o.kind !== 'open'
  const dim = (n: number) => (n ? <span className="text-[var(--danger)]">−{money(n)}</span> : <span className="text-[var(--fg-muted)]">—</span>)
  return (
    <>
      <tr className="border-b border-[var(--border)] align-top last:border-0">
        <td className="px-3 py-2 sm:ps-5">
          <Link to={`/admin/orders/${o.id}`} className="font-medium text-[var(--brand-text)] hover:underline">
            {o.orderNumber}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
            <span className={cn('rounded-full px-1.5 py-px font-medium', KIND_TONE[o.kind])}>{KIND_LABEL[o.kind]}</span>
            <span>{dayLabel(o.day)}</span>
            {o.customer ? <span className="max-w-[10rem] truncate">· {o.customer}</span> : null}
          </div>
          {o.note ? <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">“{o.note}”</p> : null}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{counted ? money(o.moneyIn) : <span className="text-[var(--fg-muted)]">{money(o.total)}</span>}</td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
          {o.missingCost ? (
            <span className="text-[var(--warning)]" title={tr('money.noCostTitle')}>
              {o.productCost ? `−${money(o.productCost)} ` : ''}{tr('money.noCost')}
            </span>
          ) : (
            dim(o.productCost)
          )}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">
          {dim(o.delivery)}
          {o.delivery && o.deliveryIsDefault ? <span className="block text-[10px] text-[var(--fg-muted)]">{tr('money.default')}</span> : null}
        </td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{dim(o.fees)}</td>
        <td className="px-2 py-2 whitespace-nowrap text-right tabular-nums">{dim(o.other)}</td>
        <td className={cn('px-2 py-2 whitespace-nowrap text-right font-semibold tabular-nums', counted && (o.profit < 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'))}>
          {counted ? signed(o.profit) : <span className="text-xs font-normal text-[var(--fg-muted)]">{tr('money.whenDelivered')}</span>}
        </td>
        <td className="px-3 py-2 text-right sm:pe-5">
          <button type="button" onClick={onEdit} className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-xs hover:border-[var(--brand)]">
            <SiteIcon name="pencil" size={12} />
            {tr('money.costs')}
          </button>
        </td>
      </tr>
      {editing ? (
        <tr className="border-b border-[var(--border)] bg-[var(--bg-muted)]/40">
          <td colSpan={8} className="px-3 py-3 sm:px-5">
            <OrderCostsEditor row={o} onDone={onDone} />
          </td>
        </tr>
      ) : null}
    </>
  )
}
