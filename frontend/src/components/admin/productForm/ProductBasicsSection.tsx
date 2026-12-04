/** Admin product form (pages/admin/ProductForm.tsx): the Active / Inactive switch and the basics (name with its Google tip, category, brand, condition). */
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { childrenOf, mainCategories, withSubCategories } from '@/lib/categoryTree'
import { cn } from '@/lib/cn'
import { productNameHint } from '@/lib/productNameHint'
import { useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'
import type { Category, ProductCondition } from '@/types'
import { FormSection } from './ProductFormNav'
import type { ProductFormState, SetProductForm } from './productFormData'

/** Tip under the product name so it can be found on Google (see lib/productNameHint). */
function NameTip({ name, brand }: { name: string; brand: string }) {
  const tr = useAdminT()
  const hint = productNameHint(name, brand)
  if (!hint) return null
  const text = tr(`pe.nameTip.${hint}` as AdminKey)
  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-2.5 py-1.5 text-xs text-[var(--fg)]">
      <SiteIcon name="search" size={13} className="mt-0.5 shrink-0 text-[var(--warning)]" />
      {text}
    </p>
  )
}

export function ProductBasicsSection({
  form,
  setForm,
  categoryList,
}: {
  form: ProductFormState
  setForm: SetProductForm
  categoryList: Category[]
}) {
  const tr = useAdminT()
  return (
    <>
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 p-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium">{tr('pe.status')}</p>
            <p className="text-xs text-[var(--fg-muted)]">
              {tr('pe.statusHint')}
            </p>
          </div>
          <div role="radiogroup" aria-label={tr('pe.statusAria')} className="inline-flex shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5">
            {[
              { value: true, label: tr('pe.active') },
              { value: false, label: tr('pe.inactive') },
            ].map((o) => (
              <button
                key={String(o.value)}
                type="button"
                role="radio"
                aria-checked={form.isActive === o.value}
                onClick={() => setForm({ ...form, isActive: o.value })}
                className={cn(
                  'h-8 rounded-full px-4 text-sm font-medium transition',
                  form.isActive === o.value
                    ? o.value
                      ? 'bg-[var(--success)] text-white'
                      : 'bg-[var(--fg)] text-[var(--bg)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <FormSection id="pf-basics" title={tr('pe.sec.basics')} />
        <div className="sm:col-span-2">
          <Input
            label={tr('pe.name')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={tr('pe.namePh')}
            required
          />
          <NameTip name={form.name} brand={form.brand} />
        </div>
        <Select
          label={tr('pe.category')}
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
          required
          placeholder={tr('pe.categoryPh')}
          // Each main category followed by its sub-categories, so "Laptops › Gaming laptops" is easy to find
          options={withSubCategories(mainCategories(categoryList), categoryList).map((c) => {
            const parentId = typeof c.parent === 'string' ? c.parent : c.parent?._id
            const parent = parentId ? categoryList.find((x) => x._id === parentId) : null
            return { value: c._id, label: parent ? `${parent.name} › ${c.name}` : c.name }
          })}
        />
        {/* A main category that has sub-categories: suggest the right one (the shop shows sub-categories with products) */}
        {(() => {
          const chosen = categoryList.find((c) => c._id === form.category)
          const subs = chosen && !chosen.parent ? childrenOf(categoryList, chosen._id) : []
          return subs.length ? (
            <p className="-mt-2 text-xs text-[var(--fg-muted)] sm:col-span-2">
              {tr('pe.subTip')}{' '}
              {subs.map((s, i) => (
                <span key={s._id}>
                  {i ? ', ' : ''}
                  <button type="button" onClick={() => setForm((f) => ({ ...f, category: s._id }))} className="font-semibold text-[var(--brand-text)] hover:underline">
                    {s.name}
                  </button>
                </span>
              ))}
              .
            </p>
          ) : null
        })()}
        <Input
          label={tr('pe.brand')}
          value={form.brand}
          onChange={(e) => setForm({ ...form, brand: e.target.value })}
          placeholder={tr('pe.brandPh')}
          required
        />
        <Select
          label={tr('pe.condition')}
          value={form.condition}
          onChange={(e) => setForm({ ...form, condition: e.target.value as ProductCondition })}
          options={[
            { value: 'new', label: tr('pe.cond.new') },
            { value: 'refurbished', label: tr('pe.cond.refurbished') },
            { value: 'used', label: tr('pe.cond.used') },
          ]}
        />
        {form.condition !== 'new' ? (
          <div className="sm:col-span-2 space-y-1.5">
            <Textarea
              label={tr('pe.condNote')}
              rows={3}
              maxLength={500}
              value={form.conditionNote}
              onChange={(e) => setForm({ ...form, conditionNote: e.target.value })}
              placeholder={tr('pe.condNotePh')}
            />
            <p className="flex justify-between gap-3 text-xs text-[var(--fg-muted)]">
              <span>{tr('pe.condNoteHint')}</span>
              <span className="shrink-0 tabular-nums">{form.conditionNote.length}/500</span>
            </p>
          </div>
        ) : null}
    </>
  )
}
