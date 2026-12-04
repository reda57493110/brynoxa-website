/** Admin product form (pages/admin/ProductForm.tsx): sale and original price with the customer preview, and the stock (opening stock on a new product, a link to the stock page when editing). */
import { Link } from 'react-router-dom'
import { Input } from '@/components/ui/Input'
import { useAdminT } from '@/store/adminLangStore'
import { FormSection } from './ProductFormNav'
import type { ProductFormState, SetProductForm } from './productFormData'

export function ProductPricingSection({
  form,
  setForm,
  isEdit,
  id,
}: {
  form: ProductFormState
  setForm: SetProductForm
  isEdit: boolean
  id: string | undefined
}) {
  const tr = useAdminT()
  return (
    <>
        <FormSection id="pf-pricing" title={tr('pe.sec.pricing')} />
        <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
          <Input
            label={tr('pe.salePrice')}
            type="number"
            min={0}
            step="0.01"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
            required
          />
          <Input
            label={tr('pe.originalPrice')}
            type="number"
            min={0}
            step="0.01"
            value={form.compareAtPrice || ''}
            onChange={(e) =>
              setForm({
                ...form,
                compareAtPrice: e.target.value === '' ? 0 : Number(e.target.value),
              })
            }
            placeholder={tr('pe.originalPh')}
          />
          <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
            {tr('pe.priceHint')}{' '}
            <span className="font-medium text-[var(--fg)]" dir="ltr">1500 DH</span>{' '}
            <span className="line-through" dir="ltr">1800 DH</span> {tr('pe.priceHintBadge')}
          </p>
          {form.compareAtPrice > 0 && form.compareAtPrice > form.price ? (
            <div className="sm:col-span-2 flex flex-wrap items-baseline gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 px-4 py-3">
              <span className="text-xs text-[var(--fg-muted)]">{tr('pe.customerPreview')}</span>
              <span className="font-display text-lg font-semibold">
                {Number(form.price).toLocaleString('fr-MA')} DH
              </span>
              <span className="text-sm text-[var(--fg-muted)] line-through">
                {Number(form.compareAtPrice).toLocaleString('fr-MA')} DH
              </span>
              <span className="rounded-full bg-[var(--fg)] px-2 py-0.5 text-[11px] font-bold text-[var(--bg)]">
                −{Math.round((1 - form.price / form.compareAtPrice) * 100)}%
              </span>
            </div>
          ) : null}
        </div>
        {isEdit ? (
          <div className="flex min-w-0 flex-col gap-1.5 text-sm">
            <span className="font-medium text-[var(--fg)]">{tr('pe.stock')}</span>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 px-3.5 py-2">
              <span>
                {tr('pe.inStock')} <span className="font-semibold tabular-nums">{form.stock}</span>
              </span>
              <Link
                to={`/admin/inventory/products/${id}`}
                className="font-medium text-[var(--brand-text)] hover:underline"
              >
                {tr('pe.manageStock')} <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="min-w-0 space-y-1.5">
            <Input
              label={tr('pe.openingStock')}
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
              required
            />
            <p className="text-xs text-[var(--fg-muted)]">
              {tr('pe.openingStockHint')}
            </p>
          </div>
        )}
    </>
  )
}
