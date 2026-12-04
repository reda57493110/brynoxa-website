import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { formatCurrency } from '@/lib/format'
import { toast } from '@/store/toastStore'
import type { SavedSegment, SegmentSettings, StoreSettings } from '@/types'
import { SaveBar, SettingsCard } from './settings/SettingsUi'
import { useReportDirty } from './settings/dirty'
import { at, type AdminKey } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const DEFAULTS: SegmentSettings = {
  newDays: 30,
  inactiveDays: 90,
  highSpendMin: 20000,
  highProfitMin: 5000,
  saved: [],
}

const SEGMENT_LABELS: Record<string, AdminKey> = {
  new: 'set.seg.s.new',
  repeat: 'set.seg.s.repeat',
  'high-spend': 'set.seg.s.highSpend',
  'high-profit': 'set.seg.s.highProfit',
  inactive: 'set.seg.s.inactive',
  wholesale: 'set.seg.s.wholesale',
  'wholesale-pending': 'set.seg.s.wholesalePending',
  outstanding: 'set.seg.s.outstanding',
}

const ACTIVITY_LABELS: Record<string, AdminKey> = {
  ordered: 'set.seg.a.ordered',
  never: 'set.seg.a.never',
  active: 'set.seg.a.active',
  inactive: 'set.seg.a.inactive',
}

const SORT_LABELS: Record<string, AdminKey> = {
  spent: 'set.seg.o.spent',
  net: 'set.seg.o.net',
  profit: 'set.seg.o.profit',
  orders: 'set.seg.o.orders',
  lastOrder: 'set.seg.o.lastOrder',
  registered: 'set.seg.o.registered',
  name: 'set.seg.o.name',
}
const label = (map: Record<string, AdminKey>, v: string | number) => (map[String(v)] ? at(map[String(v)]) : String(v))

/** Turn a saved segment's filter object into short, readable phrases. */
function describeFilters(filters: Record<string, string | number>): string[] {
  const parts: string[] = []
  const f = filters
  const has = (k: string) => f[k] !== undefined && f[k] !== ''
  const money = (k: string) => formatCurrency(Number(f[k]))
  if (has('q')) parts.push(at('set.seg.f.search', { q: f.q }))
  if (has('segment')) parts.push(at('set.seg.f.segment', { v: label(SEGMENT_LABELS, f.segment) }))
  if (has('type')) parts.push(at('set.seg.f.type', { v: f.type }))
  if (has('status')) parts.push(at('set.seg.f.status', { v: String(f.status).replace('-', ' ') }))
  if (has('activity')) parts.push(at('set.seg.f.activity', { v: label(ACTIVITY_LABELS, f.activity) }))
  if (has('registeredFrom') || has('registeredTo')) {
    parts.push(at('set.seg.f.registered', { from: f.registeredFrom ?? '…', to: f.registeredTo ?? '…' }))
  }
  if (has('from') || has('to')) parts.push(at('set.seg.f.orders', { from: f.from ?? '…', to: f.to ?? '…' }))
  if (has('minOrders') && has('maxOrders')) parts.push(at('set.seg.f.ordersRange', { min: f.minOrders, max: f.maxOrders }))
  else if (has('minOrders')) parts.push(at('set.seg.f.ordersMin', { min: f.minOrders }))
  else if (has('maxOrders')) parts.push(at('set.seg.f.ordersMax', { max: f.maxOrders }))
  if (has('minNet') && has('maxNet')) parts.push(at('set.seg.f.netRange', { min: money('minNet'), max: money('maxNet') }))
  else if (has('minNet')) parts.push(at('set.seg.f.netMin', { min: money('minNet') }))
  else if (has('maxNet')) parts.push(at('set.seg.f.netMax', { max: money('maxNet') }))
  if (has('minProfit')) parts.push(at('set.seg.f.profitMin', { min: money('minProfit') }))
  if (has('sort')) {
    parts.push(
      at(f.dir === 'asc' ? 'set.seg.f.sortedAsc' : 'set.seg.f.sorted', { v: label(SORT_LABELS, f.sort) })
    )
  }
  const known = new Set([
    'q', 'segment', 'type', 'status', 'activity', 'registeredFrom', 'registeredTo', 'from', 'to',
    'minOrders', 'maxOrders', 'minNet', 'maxNet', 'minProfit', 'sort', 'dir', 'page', 'limit',
  ])
  for (const [k, v] of Object.entries(f)) {
    if (!known.has(k) && v !== '') parts.push(`${k}: ${v}`)
  }
  return parts
}

const intError = (value: string) => {
  const n = Number(value)
  return value.trim() === '' || !Number.isInteger(n) || n < 1 || n > 3650
    ? at('set.seg.errInt')
    : undefined
}

const moneyError = (value: string) => {
  const n = Number(value)
  return value.trim() === '' || !Number.isFinite(n) || n < 0 ? at('set.seg.errMoney') : undefined
}

/** Admin: thresholds behind the built-in customer segments, and saved custom segments. */
export function CustomerSegmentSettings({ settings }: { settings?: StoreSettings }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [newDays, setNewDays] = useState('')
  const [inactiveDays, setInactiveDays] = useState('')
  const [highSpendMin, setHighSpendMin] = useState('')
  const [highProfitMin, setHighProfitMin] = useState('')
  const [saved, setSaved] = useState<SavedSegment[]>([])

  const reset = useCallback(() => {
    if (!settings) return
    const s = { ...DEFAULTS, ...settings.customerSegments }
    setNewDays(String(s.newDays))
    setInactiveDays(String(s.inactiveDays))
    setHighSpendMin(String(s.highSpendMin))
    setHighProfitMin(String(s.highProfitMin))
    setSaved(s.saved ?? [])
  }, [settings])
  useEffect(reset, [reset])

  const save = useMutation({
    mutationFn: () =>
      adminApi.settings.update({
        customerSegments: {
          newDays: Number(newDays),
          inactiveDays: Number(inactiveDays),
          highSpendMin: Number(highSpendMin),
          highProfitMin: Number(highProfitMin),
          saved,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['admin-customers'] })
      toast.success(tr('set.seg.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const errors = {
    newDays: intError(newDays),
    inactiveDays: intError(inactiveDays),
    highSpendMin: moneyError(highSpendMin),
    highProfitMin: moneyError(highProfitMin),
  }
  const invalid = Object.values(errors).some(Boolean)
  const savedCount = settings?.customerSegments?.saved?.length ?? 0

  const base = { ...DEFAULTS, ...settings?.customerSegments }
  const dirty =
    Boolean(settings) &&
    (newDays !== String(base.newDays) ||
      inactiveDays !== String(base.inactiveDays) ||
      highSpendMin !== String(base.highSpendMin) ||
      highProfitMin !== String(base.highProfitMin) ||
      saved.length !== savedCount)
  useReportDirty('segments', dirty)

  return (
    <SettingsCard
      title={tr('set.seg.title')}
      description={tr('set.seg.desc')}
      footer={
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          invalid={invalid}
          error={invalid ? tr('set.ct.fixFields') : undefined}
          onReset={reset}
          onSave={() => save.mutate()}
        />
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label={tr('set.seg.newDays')}
          type="number"
          inputMode="numeric"
          min={1}
          max={3650}
          step={1}
          value={newDays}
          onChange={(e) => setNewDays(e.target.value)}
          error={errors.newDays}
        />
        <Input
          label={tr('set.seg.inactiveDays')}
          type="number"
          inputMode="numeric"
          min={1}
          max={3650}
          step={1}
          value={inactiveDays}
          onChange={(e) => setInactiveDays(e.target.value)}
          error={errors.inactiveDays}
        />
        <Input
          label={tr('set.seg.highSpend')}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={highSpendMin}
          onChange={(e) => setHighSpendMin(e.target.value)}
          error={errors.highSpendMin}
        />
        <Input
          label={tr('set.seg.highProfit')}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={highProfitMin}
          onChange={(e) => setHighProfitMin(e.target.value)}
          error={errors.highProfitMin}
        />
      </div>

      <div className="space-y-2 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-medium">{tr('set.seg.savedTitle')}</p>
        {saved.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)]">
            {savedCount > 0 ? tr('set.seg.allRemoved') : tr('set.seg.noneSaved')}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
            {saved.map((seg, i) => {
              const parts = describeFilters(seg.filters ?? {})
              return (
                <li key={seg.id || `${seg.name}-${i}`} className="flex min-w-0 items-start justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{seg.name}</p>
                    <p className="break-words text-xs text-[var(--fg-muted)]">{parts.length ? parts.join(' · ') : tr('set.seg.all')}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setSaved((prev) => prev.filter((_, j) => j !== i))}
                  >
                    {tr('set.br.delete')}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </SettingsCard>
  )
}
