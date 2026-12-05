import { useEffect, useState } from 'react'
import { RecordDepositDialog } from '@/components/admin/RecordDepositDialog'
import { DepositsView, OrdersTabs } from '@/components/admin/DepositsView'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { Pagination } from '@/components/ui/Pagination'
import { DeleteOrderDialog, type DeletePayload } from '@/components/admin/DeleteWithReason'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { orderStatusLabel, statusesInGroup, type OrderStatusGroup } from '@/lib/orderStatus'
import { useAdminStats } from '@/hooks/useAdminStats'
import { toast } from '@/store/toastStore'
import type { Order, OrderStatus } from '@/types'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { BULK_ACTIONS, RANGES } from '@/components/admin/orders/orderListConfig'
import { PhoneOrderCard } from '@/components/admin/orders/PhoneOrderCard'
import { PhoneStatusChips } from '@/components/admin/orders/PhoneStatusChips'
import { OrdersToolbar } from '@/components/admin/orders/OrdersToolbar'
import { OrdersTable } from '@/components/admin/orders/OrdersTable'
import { OrdersBulkBar } from '@/components/admin/orders/OrdersBulkBar'

/** Admin → Orders: the order list, or Deposits & payments (?view=deposits). */
export function Orders() {
  const [params] = useSearchParams()
  return params.get('view') === 'deposits' ? <DepositsView /> : <OrdersList />
}

function OrdersList() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const stats = useAdminStats()
  const [recording, setRecording] = useState(false)
  const [params, setParams] = useSearchParams()
  // A status, "group:<group>" or "attention"
  const status = params.get('status') || ''
  const from = params.get('from') || ''
  const to = params.get('to') || ''
  const sort = params.get('sort') || ''
  const origin = params.get('origin') || ''
  const [q, setQ] = useState(params.get('q') || '')
  const page = Number(params.get('page') || 1)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // Phones: date / source / sort are tucked behind a button
  const [moreFilters, setMoreFilters] = useState(false)
  const [bulk, setBulk] = useState<(typeof BULK_ACTIONS)[number] | null>(null)

  const quickRange = !to ? RANGES.find((r) => r.from() === from)?.id : undefined
  const [customDates, setCustomDates] = useState(Boolean((from || to) && !quickRange))

  useEffect(() => {
    setQ(params.get('q') || '')
  }, [params])

  const orders = useQuery({
    queryKey: ['admin-orders', { page, status, q: params.get('q') || '', from, to, sort, origin }],
    queryFn: async () => {
      const res = await adminApi.orders.list({
        page,
        limit: 20,
        status: status || undefined,
        q: params.get('q') || undefined,
        from: from || undefined,
        to: to || undefined,
        sort: sort || undefined,
        origin: origin || undefined,
      })
      return { items: res.data.data, meta: res.data.meta }
    },
    placeholderData: keepPreviousData,
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-orders'] })
    qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    qc.invalidateQueries({ queryKey: ['admin-inventory'] })
  }

  // Phones: the quick next-step button on each order
  const quickStatus = useMutation({
    mutationFn: (v: { id: string; status: OrderStatus }) => adminApi.orders.updateStatus(v.id, { orderStatus: v.status }),
    onSuccess: (_r, v) => {
      refresh()
      toast.success(tr('orders.moved', { status: orderStatusLabel(v.status).toLowerCase() }))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DeletePayload }) => adminApi.orders.remove(id, payload),
    onSuccess: () => {
      refresh()
      toast.success(tr('orders.deleted'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const items = orders.data?.items ?? []
  const total = orders.data?.meta?.total ?? items.length
  const selectedOrders = items.filter((o) => selected.has(o._id))
  // Of the orders an action would change, those with a deposit already paid
  const depositPaid = (action: (typeof BULK_ACTIONS)[number]) =>
    selectedOrders.filter((o) => action.from.includes(o.orderStatus) && o.deposit?.status === 'received').length

  // One request per order, in turn; failures are listed and stay selected
  const runBulk = useMutation({
    mutationFn: async (action: (typeof BULK_ACTIONS)[number]) => {
      const targets = selectedOrders.filter((o) => action.from.includes(o.orderStatus))
      const failed: { order: Order; error: string }[] = []
      let done = 0
      for (const o of targets) {
        try {
          await adminApi.orders.updateStatus(o._id, { orderStatus: action.status })
          done += 1
        } catch (e) {
          failed.push({ order: o, error: getErrorMessage(e) })
        }
      }
      return { done, failed, skipped: selectedOrders.length - targets.length }
    },
    onSuccess: ({ done, failed, skipped }, action) => {
      refresh()
      setBulk(null)
      setSelected(new Set(failed.map((f) => f.order._id)))
      const moved = orderStatusLabel(action.status).toLowerCase()
      const parts = [done === 1 ? tr('orders.bulkDoneOne', { status: moved }) : tr('orders.bulkDone', { count: done, status: moved })]
      if (skipped) parts.push(tr('orders.bulkSkippedToast', { count: skipped }))
      if (failed.length) {
        parts.push(tr('orders.bulkFailed', { count: failed.length, list: failed.map((f) => `#${f.order.orderNumber} (${f.error})`).join('; ') }))
        toast.error(parts.join(' · '))
      } else {
        toast.success(parts.join(' · '))
      }
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const setFilter = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => {
      if (!v) next.delete(k)
      else next.set(k, v)
    })
    if (!('page' in patch)) next.set('page', '1')
    setParams(next)
    setSelected(new Set())
  }

  const onRange = (value: string) => {
    if (value === 'custom') {
      setCustomDates(true)
      return
    }
    setCustomDates(false)
    const r = RANGES.find((x) => x.id === value)
    setFilter({ from: r?.from(), to: undefined })
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const allOnPage = items.length > 0 && items.every((o) => selected.has(o._id))
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(items.map((o) => o._id)))

  const eligible = (a: (typeof BULK_ACTIONS)[number]) => selectedOrders.filter((o) => a.from.includes(o.orderStatus)).length
  const printSlips = (ids: string[]) => navigate(`/admin-print/slips?ids=${ids.join(',')}`)

  const count = (s: OrderStatus) => stats.data?.ordersByStatus?.[s] ?? 0
  const groupCount = (g: OrderStatusGroup) => statusesInGroup(g).reduce((a, s) => a + count(s), 0)
  const attention = stats.data?.attentionOrders ?? 0
  const filtered = Boolean(status || params.get('q') || from || to || origin)

  return (
    <div className={cn('min-w-0 space-y-3', selected.size > 0 && 'pb-20')}>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-lg font-semibold tracking-tight sm:text-xl">{tr('common.orders')}</h1>
        <div className="flex flex-wrap items-center justify-end gap-2">
        <Link
          to="/admin/orders/new"
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-fg)] hover:opacity-90"
        >
          <SiteIcon name="plus" size={13} /> {tr('orders.newOrder')}
        </Link>
        <button
          type="button"
          onClick={() => setRecording(true)}
          aria-label={tr('orders.recordDeposit')}
          title={tr('orders.recordDeposit')}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--brand-text)] hover:border-[var(--brand)] sm:px-3"
        >
          <SiteIcon name="banknote" size={13} /> <span className="hidden sm:inline">{tr('orders.recordDeposit')}</span>
        </button>
        {attention ? (
          <button
            type="button"
            onClick={() => setFilter({ status: status === 'attention' ? undefined : 'attention' })}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium',
              status === 'attention'
                ? 'border-[var(--warning)] text-[var(--warning)]'
                : 'border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            <SiteIcon name="alert" size={13} className="text-[var(--warning)]" />
            {attention}
            <span className="hidden sm:inline"> {tr(attention === 1 ? 'orders.needsAttentionOne' : 'orders.needsAttention')}</span>
          </button>
        ) : null}
        </div>
      </div>
      <OrdersTabs />
      <RecordDepositDialog open={recording} onClose={() => setRecording(false)} />

      {/* Phones: status chips instead of the status list */}
      <PhoneStatusChips status={status} orderCount={stats.data?.orderCount} attention={attention} count={count} setFilter={setFilter} />

      {/* Toolbar */}
      <OrdersToolbar
        params={params}
        q={q}
        setQ={setQ}
        status={status}
        from={from}
        to={to}
        sort={sort}
        origin={origin}
        moreFilters={moreFilters}
        setMoreFilters={setMoreFilters}
        customDates={customDates}
        quickRange={quickRange}
        onRange={onRange}
        setFilter={setFilter}
        orderCount={stats.data?.orderCount}
        attention={attention}
        count={count}
        groupCount={groupCount}
        filtered={filtered}
        onClear={() => {
          setCustomDates(false)
          setQ('')
          setParams(new URLSearchParams(sort ? { sort } : {}))
          setSelected(new Set())
        }}
      />

      {orders.isPending && !orders.data ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : orders.isError ? (
        <QueryErrorState onRetry={() => orders.refetch()} />
      ) : (
        <>
          {/* Phones */}
          <div className="md:hidden">
            <div className="flex items-center justify-between px-1 pb-1.5 text-xs text-[var(--fg-muted)]">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={allOnPage} onChange={toggleAll} disabled={!items.length} />
                {tr('orders.selectAll')}
              </label>
              <span>{total === 1 ? tr('orders.countOne') : tr('orders.count', { count: total })}</span>
            </div>
            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              {items.map((o) => (
                <PhoneOrderCard
                  key={o._id}
                  o={o}
                  selected={selected.has(o._id)}
                  onToggle={() => toggle(o._id)}
                  busy={quickStatus.isPending && quickStatus.variables?.id === o._id}
                  onNext={(st) => quickStatus.mutate({ id: o._id, status: st })}
                />
              ))}
              {!items.length ? <li className="px-4 py-6 text-center text-sm text-[var(--fg-muted)]">{tr('orders.noOrders')}</li> : null}
            </ul>
          </div>

          {/* Tablet / desktop */}
          <OrdersTable
            items={items}
            total={total}
            selected={selected}
            allOnPage={allOnPage}
            toggleAll={toggleAll}
            toggle={toggle}
            printSlips={printSlips}
            setDeleteId={setDeleteId}
          />
          <Pagination page={page} pages={orders.data?.meta?.pages || 1} onChange={(p) => setFilter({ page: String(p) })} />
        </>
      )}

      {/* Bulk bar: only the actions the selected orders allow */}
      {selected.size > 0 ? (
        <OrdersBulkBar
          selected={selected}
          onClear={() => setSelected(new Set())}
          printSlips={printSlips}
          eligible={eligible}
          busy={runBulk.isPending}
          setBulk={setBulk}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(bulk)}
        title={
          bulk
            ? eligible(bulk) === 1
              ? tr('orders.bulkTitleOne', { action: tr(bulk.label) })
              : tr('orders.bulkTitle', { action: tr(bulk.label), count: eligible(bulk) })
            : ''
        }
        description={
          bulk
            ? [
                tr('orders.bulkDesc'),
                selected.size - eligible(bulk) ? tr('orders.bulkSkipped', { count: selected.size - eligible(bulk) }) : '',
                // Cancelling orders whose deposit was paid: the money must be given back (same warning as one order)
                bulk.status === 'cancelled' && depositPaid(bulk) ? tr('orders.bulkDepositWarn', { count: depositPaid(bulk) }) : '',
                tr('orders.bulkFailNote'),
              ]
                .filter(Boolean)
                .join(' ')
            : ''
        }
        confirmLabel={bulk ? tr(bulk.label) : tr('move.confirmed')}
        loading={runBulk.isPending}
        onClose={() => setBulk(null)}
        onConfirm={() => bulk && runBulk.mutate(bulk)}
      />

      <DeleteOrderDialog
        orderId={deleteId}
        title={tr('orders.deleteTitle')}
        description={tr('orders.deleteDesc')}
        confirmLabel={tr('orders.delete')}
        loading={remove.isPending}
        onClose={() => setDeleteId(null)}
        onConfirm={(payload) => {
          if (deleteId) remove.mutate({ id: deleteId, payload }, { onSuccess: () => setDeleteId(null) })
        }}
      />
    </div>
  )
}
