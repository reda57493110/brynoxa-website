/** Admin product form (pages/admin/ProductForm.tsx): the folded "More" box — SKU, storage location, purchase cost with the margin, deposit, serial numbers, tags. */
import { Link } from 'react-router-dom'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useAdminT } from '@/store/adminLangStore'
import { FormAnchor } from './ProductFormNav'
import type { ProductFormState, SetProductForm } from './productFormData'

export function ProductMoreSection({
  form,
  setForm,
  locationOptions,
  costNumber,
  salePrice,
  canOpenSettings,
}: {
  form: ProductFormState
  setForm: SetProductForm
  locationOptions: string[]
  costNumber: number | null
  salePrice: number
  canOpenSettings: boolean
}) {
  const tr = useAdminT()
  return (
    <>
        <FormAnchor id="pf-more" />
        <details className="group sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 open:bg-transparent">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-sm font-semibold">{tr('pe.moreTitle')}</span>
              <span className="block text-xs text-[var(--fg-muted)]">{tr('pe.moreDesc')}</span>
            </span>
            <SiteIcon name="chevron-down" size={16} className="shrink-0 text-[var(--fg-muted)] transition group-open:rotate-180" />
          </summary>
          <div className="grid min-w-0 gap-4 border-t border-[var(--border)] p-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
            <Input
              label="SKU"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder={tr('pe.skuPh')}
            />
              <p className="text-xs text-[var(--fg-muted)]">{tr('pe.skuHint')}</p>
            </div>
            <div className="min-w-0">
              <Input
                label={tr('pe.location')}
                list="product-inventory-locations"
                maxLength={80}
                value={form.inventoryLocation}
                onChange={(e) => setForm({ ...form, inventoryLocation: e.target.value })}
                placeholder={locationOptions.length ? tr('pe.locationPick') : tr('pe.locationPh')}
              />
              <datalist id="product-inventory-locations">
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
              <div className="sm:col-span-2 space-y-1.5">
              <div className="sm:max-w-[calc(50%-0.5rem)]">
                <Input
                  label={tr('pe.costPrice')}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  placeholder={tr('pe.costPh')}
                />
              </div>
              <p className="text-xs text-[var(--fg-muted)]">
                {tr('pe.costHint')}
              </p>
              {costNumber !== null && salePrice > 0 ? (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-[var(--fg-muted)]">
                    {tr('pe.margin')}{' '}
                    <span className="font-semibold tabular-nums text-[var(--fg)]">
                      {(((salePrice - costNumber) / salePrice) * 100).toFixed(1)}%
                    </span>{' '}
                    ({tr('pe.perUnit', { amount: (salePrice - costNumber).toLocaleString('fr-MA') })})
                  </span>
                  {costNumber >= salePrice ? (
                    <span className="font-medium text-[var(--warning)]">
                      {tr('pe.costHigher')}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
            <Select
              label={tr('pe.deposit')}
              value={form.depositType}
              onChange={(e) =>
                setForm({ ...form, depositType: e.target.value as typeof form.depositType })
              }
              options={[
                { value: 'none', label: tr('pe.depositNone') },
                { value: 'fixed', label: tr('pe.depositFixed') },
                { value: 'percent', label: tr('pe.depositPercent') },
              ]}
            />
            {form.depositType !== 'none' ? (
              <Input
                label={form.depositType === 'percent' ? tr('pe.depositPct') : tr('pe.depositPerUnit')}
                type="number"
                min={0}
                max={form.depositType === 'percent' ? 100 : undefined}
                step="0.01"
                value={form.depositValue || ''}
                onChange={(e) =>
                  setForm({ ...form, depositValue: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                required
              />
            ) : null}
            <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
              {tr('pe.depositHint')}
            </p>
          </div>
              <label className="sm:col-span-2 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.serialTracking}
                onChange={(e) => setForm({ ...form, serialTracking: e.target.checked })}
              />
              <span>
                <span className="block text-sm font-medium">{tr('pe.serial')}</span>
                <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                  {tr('pe.serialHint')}
                </span>
              </span>
            </label>
              <Input
              label={tr('pe.tags')}
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
            />
                <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
              {tr('pe.refurbHint')}{' '}
              <Link to="/admin/inventory" className="text-[var(--brand-text)] hover:underline">
                {tr('pe.refurbLink')}
              </Link>{' '}
              {tr('pe.refurbHintEnd')}
              {canOpenSettings ? (
                <>
                  {' '}{tr('pe.locationsManaged')}{' '}
                  <Link to="/admin/inventory/settings" className="text-[var(--brand-text)] hover:underline">
                    {tr('pe.locationsLink')}
                  </Link>
                  .
                </>
              ) : null}
            </p>
            </div>
        </details>
    </>
  )
}
