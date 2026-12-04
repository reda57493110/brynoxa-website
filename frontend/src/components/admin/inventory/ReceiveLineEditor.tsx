import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { Textarea } from '@/components/ui/Textarea'
import { formatCurrency } from '@/lib/format'
import type { AdminKey } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'
import type { LineAnalysis, ReceiveLineState, UnitResult } from './ReceiveLine'
import { UNIT_RESULT_OPTIONS } from './ReceiveLine'
import { nativeSelect } from './MovementLabels'
import { ReceiveProductPicker } from './ReceiveProductPicker'

const CONDITION_KEY: Record<string, AdminKey> = { new: 'ops.cond.new', refurbished: 'ops.cond.refurbished', used: 'ops.cond.used' }

export function ReceiveLineEditor({
  index,
  line,
  analysis,
  requireInspection,
  showErrors,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number
  line: ReceiveLineState
  analysis: LineAnalysis
  requireInspection: boolean
  showErrors: boolean
  canRemove: boolean
  onChange: (patch: Partial<ReceiveLineState>) => void
  onRemove: () => void
}) {
  const tr = useAdminT()
  const { counts, errors, qty } = analysis
  const p = line.product
  const err = (k: keyof LineAnalysis['errors']) => (showErrors ? errors[k] : undefined)
  const defaultResult: UnitResult = requireInspection ? 'awaitingInspection' : 'available'

  const setAll = (result: UnitResult) => {
    const next = { ...line.unitResults }
    for (const s of analysis.serials) next[s] = { fault: next[s]?.fault ?? '', result }
    onChange({ unitResults: next })
  }

  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-[var(--border)] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold">{tr('ops.line.title', { n: index + 1 })}</legend>
        {canRemove ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={tr('ops.line.removeAria', { n: index + 1 })}>
            <SiteIcon name="trash" size={14} /> {tr('ops.line.remove')}
          </Button>
        ) : null}
      </div>

      {p ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{p.name}</span>
            <span className="block truncate text-xs text-[var(--fg-muted)]">{p.sku}</span>
          </span>
          {p.condition ? <Badge variant={p.condition === 'new' ? 'muted' : 'warning'}>{CONDITION_KEY[p.condition] ? tr(CONDITION_KEY[p.condition]) : p.condition}</Badge> : null}
          {p.serialTracking ? <Badge variant="brand">{tr('ops.line.serialsRequired')}</Badge> : null}
          <Button type="button" variant="outline" size="sm" onClick={() => onChange({ product: null, unitResults: {} })}>
            {tr('ops.line.change')}
          </Button>
        </div>
      ) : (
        <ReceiveProductPicker onPick={(prod) => onChange({ product: prod, unitResults: {} })} error={err('product')} />
      )}

      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <Input
          label={tr('ops.line.qty')}
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={line.qty}
          onChange={(e) => onChange({ qty: e.target.value })}
          error={err('qty')}
        />
        <Input
          label={tr('ops.line.unitCost')}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder={tr('ops.optional')}
          value={line.unitCost}
          onChange={(e) => onChange({ unitCost: e.target.value })}
          error={err('cost')}
        />
        <Input
          label={tr('ops.line.warranty')}
          placeholder={tr('ops.line.warrantyPh')}
          maxLength={200}
          value={line.warranty}
          onChange={(e) => onChange({ warranty: e.target.value })}
        />
      </div>

      <Textarea
        label={p?.serialTracking ? tr('ops.line.serialsReq') : tr('ops.line.serialsOpt')}
        rows={3}
        className="min-h-20 font-mono text-xs"
        value={line.serialsText}
        onChange={(e) => onChange({ serialsText: e.target.value })}
        error={showErrors || (p?.serialTracking && analysis.serials.length > qty) ? errors.serials : undefined}
      />

      {analysis.perSerial ? (
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{tr('ops.line.perUnit')}</p>
            <label className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
              {tr('ops.line.setAll')}
              <select
                className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2 text-xs text-[var(--fg)]"
                value=""
                onChange={(e) => e.target.value && setAll(e.target.value as UnitResult)}
              >
                <option value="">{tr('ops.choose')}</option>
                {UNIT_RESULT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {analysis.serials.map((serial) => {
              const r = line.unitResults[serial]
              const result = r?.result ?? defaultResult
              const needsFault = result === 'defective' || result === 'underRepair'
              return (
                <li key={serial} className="grid min-w-0 gap-2 rounded-lg border border-[var(--border)] p-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <span className="self-center truncate font-mono text-xs">{serial}</span>
                  <select
                    aria-label={tr('ops.line.resultFor', { serial })}
                    className={nativeSelect}
                    value={result}
                    onChange={(e) =>
                      onChange({
                        unitResults: { ...line.unitResults, [serial]: { fault: r?.fault ?? '', result: e.target.value as UnitResult } },
                      })
                    }
                  >
                    {UNIT_RESULT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {needsFault ? (
                    <input
                      aria-label={tr('ops.line.faultFor', { serial })}
                      className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 text-sm sm:col-span-2"
                      placeholder={tr('ops.line.faultPh')}
                      maxLength={300}
                      value={r?.fault ?? ''}
                      onChange={(e) =>
                        onChange({ unitResults: { ...line.unitResults, [serial]: { result, fault: e.target.value } } })
                      }
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium">{tr('ops.line.results')}</p>
          <div className="grid min-w-0 grid-cols-3 gap-2">
            <Input
              label={tr('ops.line.passed')}
              type="number"
              inputMode="numeric"
              min={0}
              value={line.passed}
              placeholder="0"
              onChange={(e) => onChange({ passed: e.target.value })}
            />
            <Input
              label={tr('ops.line.defective')}
              type="number"
              inputMode="numeric"
              min={0}
              value={line.defective}
              placeholder="0"
              onChange={(e) => onChange({ defective: e.target.value })}
            />
            <Input
              label={tr('ops.line.toRepair')}
              type="number"
              inputMode="numeric"
              min={0}
              value={line.repair}
              placeholder="0"
              onChange={(e) => onChange({ repair: e.target.value })}
            />
          </div>
          {errors.counts ? (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {errors.counts}
            </p>
          ) : null}
          {p?.serialTracking ? (
            <p className="text-xs text-[var(--fg-muted)]">{tr('ops.line.enterSerials')}</p>
          ) : null}
        </div>
      )}

      <Textarea
        label={tr('ops.line.faultNotes')}
        rows={2}
        className="min-h-16"
        maxLength={500}
        placeholder={tr('ops.line.faultNotesPh')}
        value={line.faultNotes}
        onChange={(e) => onChange({ faultNotes: e.target.value })}
      />

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-sm" aria-live="polite">
        <span className="min-w-0 break-words">
          <strong>{qty}</strong>
          {tr('ops.line.sum', {
            available: counts.available,
            defective: counts.defective,
            repair: counts.underRepair,
            inspect: counts.awaitingInspection,
          })}
        </span>
        <span className="tabular-nums font-semibold">{analysis.total !== null ? formatCurrency(analysis.total) : '—'}</span>
      </div>
    </fieldset>
  )
}
