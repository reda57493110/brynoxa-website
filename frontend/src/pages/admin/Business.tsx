import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { businessApi, type BusinessCustomer, type SupplierCard, type SupplierRow } from '@/api/businessApi'
import { getErrorMessage } from '@/api/client'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { BusinessApplications, MakeBusinessCustomer } from '@/components/admin/BusinessApplications'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon, type SiteIconName } from '@/components/ui/SiteIcon'
import { Spinner } from '@/components/ui/Spinner'
import { Textarea } from '@/components/ui/Textarea'
import { waNumber } from '@/lib/customerContact'
import { formatCurrency, formatDate } from '@/lib/format'
import { hasPermission } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { useAuthStore } from '@/store/authStore'
import { useAdminT } from '@/store/adminLangStore'
import { toast } from '@/store/toastStore'

type Tab = 'customers' | 'suppliers'

function Tile({ icon, label, value, tone }: { icon: SiteIconName; label: string; value: string | number; tone?: 'warning' }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:p-4">
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-xl',
          tone === 'warning'
            ? 'bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]'
            : 'bg-[color-mix(in_srgb,var(--brand)_14%,transparent)] text-[var(--brand-text)]'
        )}
      >
        <SiteIcon name={icon} size={18} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight text-[var(--fg-muted)]">{label}</span>
        <span className="block text-lg font-bold tabular-nums">{value}</span>
      </span>
    </div>
  )
}

const search = (q: string, ...fields: (string | undefined)[]) => {
  const s = q.trim().toLowerCase()
  return !s || fields.some((f) => (f || '').toLowerCase().includes(s))
}

/* ---------------- Business customers ---------------- */

const STATUS: Record<BusinessCustomer['status'], { key: 'biz.approved' | 'biz.pending' | 'biz.rejected' | 'biz.none'; variant: BadgeVariant }> = {
  approved: { key: 'biz.approved', variant: 'success' },
  pending: { key: 'biz.pending', variant: 'warning' },
  rejected: { key: 'biz.rejected', variant: 'danger' },
  none: { key: 'biz.none', variant: 'muted' },
}

function CustomersTab() {
  const tr = useAdminT()
  const [q, setQ] = useState('')
  const [making, setMaking] = useState(false)
  const canEdit = hasPermission(useAuthStore((st) => st.user?.role), 'customers:write')
  const data = useQuery({ queryKey: ['admin-business-customers'], queryFn: async () => (await businessApi.customers()).data.data })
  // Applications have their own box above; the list shows the others
  const all = useMemo(() => (data.data?.items ?? []).filter((c) => c.status !== 'pending'), [data.data])
  const items = useMemo(() => all.filter((c) => search(q, c.company, c.name, c.phone, c.email, c.taxId)), [all, q])

  if (data.isLoading) return <Loading />
  if (data.isError) return <QueryErrorState onRetry={() => data.refetch()} />
  const s = data.data!.summary
  const tiers = data.data!.tiers ?? []
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile icon="warehouse" label={tr('biz.accounts')} value={s.accounts} />
        <Tile icon="clock" label={tr('biz.waiting')} value={s.pending} tone={s.pending ? 'warning' : undefined} />
        <Tile icon="banknote" label={tr('biz.bought')} value={formatCurrency(s.bought)} />
        <Tile icon="truck" label={tr('biz.openOrders')} value={s.openOrders} />
      </div>
      {canEdit ? <BusinessApplications items={data.data!.items.filter((c) => c.status === 'pending')} tiers={tiers} /> : null}
      <Panel
        title={tr('biz.tabCustomers')}
        actions={
          canEdit ? (
            <Button size="sm" onClick={() => setMaking(true)}>
              <SiteIcon name="plus" size={14} /> {tr('biz.makeBusiness')}
            </Button>
          ) : null
        }
      >
        {making ? <MakeBusinessCustomer tiers={tiers} onClose={() => setMaking(false)} /> : null}
        {all.length ? (
          <div className="space-y-3">
            <Input placeholder={tr('biz.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="-mx-1 divide-y divide-[var(--border)]">
              {items.map((c) => (
                <li key={c._id} className="grid gap-2 px-1 py-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] sm:items-center sm:gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{c.company || c.name}</p>
                    <p className="truncate text-xs text-[var(--fg-muted)]">
                      {c.company ? c.name : ''}
                      {c.company && c.phone ? ' · ' : ''}
                      {c.phone ? <span dir="ltr">{c.phone}</span> : null}
                      {c.taxId ? ` · ICE ${c.taxId}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={STATUS[c.status].variant}>{tr(STATUS[c.status].key)}</Badge>
                    {c.tier ? <span className="text-xs text-[var(--fg-muted)]">{tr('biz.tierOff', { name: c.tier.name, pct: c.tier.discountPercent })}</span> : null}
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold tabular-nums">{formatCurrency(c.bought)}</p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {c.orders} {tr('biz.colOrders').toLowerCase()}
                      {c.open ? ` · ${tr('biz.inProgress', { count: c.open })}` : ''}
                      {' · '}
                      {c.lastOrderAt ? formatDate(c.lastOrderAt) : tr('biz.never')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 sm:justify-end">
                    {waNumber(c.phone) ? (
                      <a
                        href={`https://wa.me/${waNumber(c.phone)}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={tr('biz.whatsapp')}
                        className="grid size-8 place-items-center rounded-full border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--brand-text)]"
                      >
                        <SiteIcon name="chat" size={15} />
                      </a>
                    ) : null}
                    <Link
                      to={`/admin/customers/${c._id}`}
                      className={cn(
                        'inline-flex h-8 items-center rounded-full px-3 text-sm font-medium',
                        c.status === 'pending' ? 'bg-[var(--brand)] text-[var(--brand-fg)]' : 'border border-[var(--border)] hover:border-[var(--brand)]'
                      )}
                    >
                      {tr(c.status === 'pending' ? 'biz.review' : 'biz.open')}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('biz.noCustomers')}</p>
        )}
      </Panel>
    </div>
  )
}

/* ---------------- Suppliers ---------------- */

const EMPTY: SupplierCard = { name: '', contactName: '', phone: '', email: '', ice: '', city: '', address: '', sells: '', paymentTerms: '', notes: '', isActive: true }

function SupplierForm({ start, id, onDone }: { start: SupplierCard; id?: string; onDone: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [card, setCard] = useState<SupplierCard>({ ...EMPTY, ...start })
  const set = (k: keyof SupplierCard) => (e: { target: { value: string } }) => setCard((c) => ({ ...c, [k]: e.target.value }))
  const save = useMutation({
    mutationFn: async () => {
      const body = { ...card, name: card.name.trim() }
      return id ? businessApi.updateSupplier(id, body) : businessApi.createSupplier(body)
    },
    onSuccess: () => {
      toast.success(tr('biz.saved'))
      qc.invalidateQueries({ queryKey: ['admin-business-suppliers'] })
      qc.invalidateQueries({ queryKey: ['admin-business-supplier'] })
      onDone()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={tr('biz.form.name')} value={card.name} onChange={set('name')} maxLength={120} required autoFocus />
        <Input label={tr('biz.form.contactName')} value={card.contactName} onChange={set('contactName')} maxLength={120} />
        <Input label={tr('biz.form.phone')} value={card.phone} onChange={set('phone')} type="tel" dir="ltr" maxLength={30} />
        <Input label={tr('biz.form.email')} value={card.email} onChange={set('email')} type="email" dir="ltr" maxLength={160} />
        <Input label={tr('biz.form.ice')} value={card.ice} onChange={set('ice')} dir="ltr" maxLength={30} />
        <Input label={tr('biz.form.city')} value={card.city} onChange={set('city')} maxLength={60} />
      </div>
      <Input label={tr('biz.form.address')} value={card.address} onChange={set('address')} maxLength={240} />
      <Input label={tr('biz.form.sells')} placeholder={tr('biz.form.sellsPh')} value={card.sells} onChange={set('sells')} maxLength={240} />
      <Input label={tr('biz.form.paymentTerms')} placeholder={tr('biz.form.paymentTermsPh')} value={card.paymentTerms} onChange={set('paymentTerms')} maxLength={120} />
      <Textarea label={tr('biz.form.notes')} value={card.notes} onChange={set('notes')} rows={3} maxLength={2000} />
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={card.isActive !== false} onChange={(e) => setCard((c) => ({ ...c, isActive: e.target.checked }))} className="size-4 accent-[var(--brand)]" />
        {tr('biz.form.active')}
      </label>
      {id ? <p className="text-xs text-[var(--fg-muted)]">{tr('biz.form.renameHint')}</p> : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onDone}>
          {tr('biz.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!card.name.trim()}>
          {tr('biz.save')}
        </Button>
      </div>
    </form>
  )
}

function SupplierDetailView({ nameKey, onEdit, onClose }: { nameKey: string; onEdit: (card: SupplierCard, id?: string) => void; onClose: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const d = useQuery({ queryKey: ['admin-business-supplier', nameKey], queryFn: async () => (await businessApi.supplier(nameKey)).data.data })
  const remove = useMutation({
    mutationFn: async (id: string) => businessApi.deleteSupplier(id),
    onSuccess: () => {
      toast.success(tr('biz.deleted'))
      qc.invalidateQueries({ queryKey: ['admin-business-suppliers'] })
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  if (d.isLoading) return <Loading />
  if (d.isError || !d.data) return <QueryErrorState onRetry={() => d.refetch()} />
  const { card, totals } = d.data
  const info: [SiteIconName, string | undefined][] = card
    ? [
        ['user', card.contactName],
        ['phone', card.phone],
        ['mail', card.email],
        ['home', [card.address, card.city].filter(Boolean).join(', ')],
        ['tag', card.sells],
        ['banknote', card.paymentTerms],
        ['shield', card.ice ? `ICE ${card.ice}` : ''],
      ]
    : []
  return (
    <div className="space-y-4">
      {card ? (
        <div className="space-y-2 rounded-xl border border-[var(--border)] p-3">
          <ul className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
            {info
              .filter(([, v]) => v)
              .map(([icon, v]) => (
                <li key={icon} className="flex min-w-0 items-center gap-2">
                  <SiteIcon name={icon} size={14} className="shrink-0 text-[var(--fg-muted)]" />
                  <span className="truncate" dir={icon === 'phone' || icon === 'mail' ? 'ltr' : undefined}>
                    {v}
                  </span>
                </li>
              ))}
          </ul>
          {card.notes ? <p className="whitespace-pre-wrap text-sm text-[var(--fg-muted)]">{card.notes}</p> : null}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={() => onEdit(card, card._id)}>
              <SiteIcon name="pencil" size={14} /> {tr('biz.edit')}
            </Button>
            {waNumber(card.phone) ? (
              <a
                href={`https://wa.me/${waNumber(card.phone)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] px-3 text-sm font-medium hover:border-[var(--brand)]"
              >
                <SiteIcon name="chat" size={14} /> {tr('biz.whatsapp')}
              </a>
            ) : null}
            <Button size="sm" variant="ghost" className="text-[var(--danger)]" onClick={() => setConfirm(true)}>
              <SiteIcon name="trash" size={14} /> {tr('biz.delete')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border)] p-3 text-sm">
          <span className="text-[var(--fg-muted)]">{tr('biz.unsavedHint')}</span>
          <Button size="sm" onClick={() => onEdit({ ...EMPTY, name: d.data!.name })}>
            {tr('biz.saveSupplier')}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[var(--bg-muted)]/50 p-2">
          <p className="text-lg font-bold tabular-nums">{totals.receipts}</p>
          <p className="text-[11px] text-[var(--fg-muted)]">{tr('biz.colDeliveries')}</p>
        </div>
        <div className="rounded-xl bg-[var(--bg-muted)]/50 p-2">
          <p className="text-lg font-bold tabular-nums">{totals.units}</p>
          <p className="text-[11px] text-[var(--fg-muted)]">{tr('biz.colUnits')}</p>
        </div>
        <div className="rounded-xl bg-[var(--bg-muted)]/50 p-2">
          <p className="text-lg font-bold tabular-nums">{totals.spent === undefined ? '—' : totals.spent === null ? '—' : formatCurrency(totals.spent)}</p>
          <p className="text-[11px] text-[var(--fg-muted)]">{tr('biz.colSpent')}</p>
        </div>
      </div>

      {d.data.products.length ? (
        <div>
          <p className="mb-1.5 text-sm font-semibold">{tr('biz.detailProducts')}</p>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {d.data.products.slice(0, 30).map((p) => (
              <li key={p.product || p.sku || p.name} className="flex min-w-0 items-center justify-between gap-3 px-3 py-2 text-sm">
                {p.product ? (
                  <Link to={`/admin/inventory/products/${p.product}`} className="min-w-0 truncate hover:text-[var(--brand-text)]">
                    {p.name || p.sku}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate">{p.name || p.sku}</span>
                )}
                <span className="shrink-0 text-xs tabular-nums text-[var(--fg-muted)]">
                  × {p.qty}
                  {p.lastCost !== undefined ? ` · ${tr('biz.lastCost', { price: formatCurrency(p.lastCost) })}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {d.data.receipts.length ? (
        <div>
          <p className="mb-1.5 text-sm font-semibold">{tr('biz.detailDeliveries')}</p>
          <ul className="max-h-64 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
            {d.data.receipts.map((r) => (
              <li key={r._id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block">{formatDate(r.receivedAt)}</span>
                  <span className="block truncate text-xs text-[var(--fg-muted)]">
                    {r.reference ? `${tr('biz.ref', { ref: r.reference })} · ` : ''}
                    {r.lines === 1 ? tr('biz.line1', { units: r.units }) : tr('biz.lines', { count: r.lines, units: r.units })}
                  </span>
                </span>
                {r.cost !== undefined && r.cost !== null ? <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(r.cost)}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {card ? (
        <ConfirmDialog
          open={confirm}
          title={tr('biz.delete')}
          description={tr('biz.deleteConfirm', { name: card.name })}
          confirmLabel={tr('biz.delete')}
          loading={remove.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() => remove.mutate(card._id)}
        />
      ) : null}
    </div>
  )
}

function SuppliersTab() {
  const tr = useAdminT()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<SupplierRow | null>(null)
  const [editing, setEditing] = useState<{ card: SupplierCard; id?: string } | null>(null)
  const data = useQuery({ queryKey: ['admin-business-suppliers'], queryFn: async () => (await businessApi.suppliers()).data.data })
  const items = useMemo(() => (data.data?.items ?? []).filter((s) => search(q, s.name, s.contactName, s.phone, s.city, s.sells, s.ice)), [data.data, q])

  if (data.isLoading) return <Loading />
  if (data.isError) return <QueryErrorState onRetry={() => data.refetch()} />
  const s = data.data!.summary
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile icon="warehouse" label={tr('biz.suppliers')} value={s.suppliers} />
        <Tile icon="truck" label={tr('biz.receipts')} value={s.receipts} />
        {s.spent !== undefined ? <Tile icon="banknote" label={tr('biz.spent')} value={formatCurrency(s.spent)} /> : null}
        <Tile icon="alert" label={tr('biz.unsaved')} value={s.unsaved} tone={s.unsaved ? 'warning' : undefined} />
      </div>
      <Panel
        title={tr('biz.tabSuppliers')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/inventory/receive" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] px-3 text-sm font-medium hover:border-[var(--brand)]">
              <SiteIcon name="boxes" size={14} /> {tr('biz.receive')}
            </Link>
            <Button size="sm" onClick={() => setEditing({ card: EMPTY })}>
              <SiteIcon name="plus" size={14} /> {tr('biz.addSupplier')}
            </Button>
          </div>
        }
      >
        {data.data!.items.length ? (
          <div className="space-y-3">
            <Input placeholder={tr('biz.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="-mx-1 divide-y divide-[var(--border)]">
              {items.map((row) => (
                <li key={row.nameKey}>
                  <button
                    type="button"
                    onClick={() => setOpen(row)}
                    className="grid w-full gap-2 rounded-xl px-1 py-3 text-start hover:bg-[var(--bg-muted)]/40 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)] sm:items-center sm:gap-4"
                  >
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold">{row.name}</span>
                        {!row.saved ? <Badge variant="warning">{tr('biz.unsaved')}</Badge> : row.isActive === false ? <Badge variant="muted">{tr('biz.inactive')}</Badge> : null}
                      </span>
                      <span className="block truncate text-xs text-[var(--fg-muted)]">
                        {[row.sells, row.city, row.contactName].filter(Boolean).join(' · ') || (row.saved ? '' : tr('biz.unsavedHint'))}
                      </span>
                    </span>
                    <span className="text-sm">
                      <span className="block tabular-nums">
                        {row.receipts} {tr('biz.colDeliveries').toLowerCase()} · {row.units} {tr('biz.colUnits').toLowerCase()}
                      </span>
                      <span className="block text-xs text-[var(--fg-muted)]">{row.lastAt ? `${tr('biz.colLastDelivery')}: ${formatDate(row.lastAt)}` : '—'}</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums sm:text-end">
                      {row.spent === undefined ? '' : row.spent === null ? '—' : formatCurrency(row.spent)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('biz.noSuppliers')}</p>
        )}
      </Panel>

      <Modal open={Boolean(open) && !editing} onClose={() => setOpen(null)} title={open?.name ?? ''} size="lg">
        {open ? <SupplierDetailView nameKey={open.nameKey} onEdit={(card, id) => setEditing({ card, id })} onClose={() => setOpen(null)} /> : null}
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? tr('biz.edit') : tr('biz.addSupplier')} size="lg">
        {editing ? (
          <SupplierForm
            start={editing.card}
            id={editing.id}
            onDone={() => {
              setEditing(null)
              setOpen(null)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}

function Loading() {
  return (
    <div className="flex justify-center py-12">
      <Spinner size="lg" />
    </div>
  )
}

/**
 * Admin → Business: business customers (companies buying from the shop: wholesale / business
 * accounts, what they bought) and suppliers (companies the shop buys from: contact card, what was
 * bought, from the stock receipts). Server: services/business.service.ts.
 */
export function Business() {
  const tr = useAdminT()
  const role = useAuthStore((s) => s.user?.role)
  const tabs = (
    [
      ['customers', 'biz.tabCustomers', hasPermission(role, 'customers:read')],
      ['suppliers', 'biz.tabSuppliers', hasPermission(role, 'inventory:write')],
    ] as const
  ).filter(([, , ok]) => ok)
  const [tab, setTab] = useState<Tab>(tabs[0]?.[0] ?? 'customers')

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader title={tr('biz.title')} description={tr('biz.desc')} />
      {tabs.length > 1 ? (
        <div role="tablist" className="flex gap-1 border-b border-[var(--border)]">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition',
                tab === id ? 'border-[var(--brand)] text-[var(--fg)]' : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              {tr(label)}
            </button>
          ))}
        </div>
      ) : null}
      {tab === 'customers' ? <CustomersTab /> : <SuppliersTab />}
    </div>
  )
}
