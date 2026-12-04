/** Admin → Profit → Expenses tab: add an expense and the list of expenses in the period. Used by pages/admin/Profit.tsx. */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Panel } from '@/components/admin/Panel'
import { dayLabel } from '@/lib/salesBuckets'
import { formatCurrency } from '@/lib/format'
import { toast } from '@/store/toastStore'
import type { ExpenseCategory, ProfitReport } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { EXPENSE_LABEL, money, parseAmount, todayKey } from './profitFormat'

export function ExpensesTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('ads')
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(todayKey)
  const [confirming, setConfirming] = useState<{ id: string; label: string } | null>(null)
  const parsed = parseAmount(amount)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-profit'] })
    qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
  }
  const add = useMutation({
    mutationFn: () => adminApi.profit.addExpense({ label: label.trim(), category, amount: parsed as number, day }),
    onSuccess: () => {
      refresh()
      setLabel('')
      setAmount('')
      toast.success(tr('money.exp.added'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: string) => adminApi.profit.deleteExpense(id),
    onSuccess: () => {
      refresh()
      setConfirming(null)
      toast.success(tr('money.exp.deleted'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  const canAdd = label.trim() && typeof parsed === 'number' && parsed > 0 && day

  return (
    <div className="space-y-4">
      <Panel title={tr('money.exp.addTitle')} description={tr('money.exp.addDesc')}>
        <form
          className="grid gap-2 sm:grid-cols-[2fr_1.3fr_1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            if (canAdd) add.mutate()
          }}
        >
          <Input label={tr('money.exp.what')} placeholder={tr('money.exp.whatPh')} maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
          <Select
            label={tr('money.exp.type')}
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            options={(Object.keys(EXPENSE_LABEL) as ExpenseCategory[]).map((c) => ({ value: c, label: EXPENSE_LABEL[c] }))}
          />
          <Input label={tr('money.amountDh')} inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Input label={tr('money.exp.date')} type="date" value={day} max={todayKey()} onChange={(e) => setDay(e.target.value)} />
          <Button type="submit" className="h-11" loading={add.isPending} disabled={!canAdd}>
            {tr('money.exp.add')}
          </Button>
        </form>
      </Panel>

      <Panel title={tr('money.exp.listTitle', { amount: formatCurrency(r.totals.expenses) })} description={`${dayLabel(r.from)} – ${dayLabel(r.to)}`}>
        {r.expenses.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--fg-muted)]">{tr('money.exp.none')}</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {r.expenses.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.label}</p>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {EXPENSE_LABEL[e.category]} · {dayLabel(e.day)}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums text-[var(--danger)]">−{money(e.amount)}</span>
                <button
                  type="button"
                  aria-label={tr('money.exp.deleteAria', { label: e.label })}
                  disabled={remove.isPending}
                  onClick={() => setConfirming({ id: e.id, label: e.label })}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--fg-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--danger)]"
                >
                  <SiteIcon name="trash" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(confirming)}
        title={tr('money.delete')}
        description={tr('money.exp.confirm', { label: confirming?.label ?? '' })}
        confirmLabel={tr('money.delete')}
        loading={remove.isPending}
        onClose={() => setConfirming(null)}
        onConfirm={() => confirming && remove.mutate(confirming.id)}
      />
    </div>
  )
}
