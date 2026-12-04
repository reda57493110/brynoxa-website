/** Admin product form (pages/admin/ProductForm.tsx): where the product shows — "Complete your setup" preview and picks, the setups it belongs to, and the home Top picks ticks. */
import { SiteIcon } from '@/components/ui/SiteIcon'
import { RecommendedPicker } from '@/components/admin/RecommendedPicker'
import { SetupPreview } from '@/components/admin/SetupPreview'
import { useAdminShopTexts, useAdminT } from '@/store/adminLangStore'
import { cn } from '@/lib/cn'
import { SETUP_ICON, SETUP_IDS, type SetupId } from '@/lib/setups'
import { FormSection } from './ProductFormNav'
import type { ProductFormState, SetProductForm } from './productFormData'

export function ProductVisibilitySection({
  form,
  setForm,
  id,
  specTemplate,
  specs,
  autoSetups,
}: {
  form: ProductFormState
  setForm: SetProductForm
  id: string | undefined
  specTemplate: string | null
  /** The product's specs as saved (empty while the spec fields load). */
  specs: Record<string, string>
  autoSetups: SetupId[]
}) {
  // Setup names (Gaming, Study…) as the shop says them, in the admin language
  const shopTexts = useAdminShopTexts()
  const tr = useAdminT()
  return (
    <>
        <FormSection id="pf-visibility" title={tr('pe.sec.visibilityFull')} />
        <SetupPreview
          draft={{
            productId: id,
            name: form.name,
            category: form.category,
            specTemplate: specTemplate || undefined,
            tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
            specs,
          }}
          picks={form.recommended}
          hidden={form.recommendedHidden}
          only={form.recommendedOnly}
          onPin={(p) =>
            setForm((f) => (f.recommended.some((r) => r._id === p._id) ? f : { ...f, recommended: [...f.recommended, p] }))
          }
          onHide={(p) =>
            setForm((f) =>
              f.recommendedHidden.some((r) => r._id === p._id) ? f : { ...f, recommendedHidden: [...f.recommendedHidden, p] }
            )
          }
          onUnhide={(hid) => setForm((f) => ({ ...f, recommendedHidden: f.recommendedHidden.filter((r) => r._id !== hid) }))}
        />
        <RecommendedPicker
          value={form.recommended}
          onChange={(recommended) => setForm({ ...form, recommended })}
          only={form.recommendedOnly}
          onOnlyChange={(recommendedOnly) => setForm({ ...form, recommendedOnly })}
          excludeId={id}
        />
        <div className="sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 p-4">
          <p className="text-sm font-medium">{tr('pe.setups')}</p>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            {tr('pe.setupsHint')}
            {autoSetups.length ? ` (${tr('pe.setupsNow', { list: autoSetups.map((s) => shopTexts.setups[s].name).join(', ') })})` : ` (${tr('pe.setupsNowNone')})`}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SETUP_IDS.map((s) => {
              const on = form.setups.includes(s)
              return (
                <label
                  key={s}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition',
                    on ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] font-semibold' : 'border-[var(--border)] bg-[var(--bg)]'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, setups: e.target.checked ? [...f.setups, s] : f.setups.filter((x) => x !== s) }))
                    }
                  />
                  <SiteIcon name={SETUP_ICON[s]} size={14} />
                  {shopTexts.setups[s].name}
                </label>
              )
            })}
          </div>
        </div>
        <div className="sm:col-span-2 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isFeatured}
              onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium">{tr('pe.topFirst')}</span>
              <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                {tr('pe.topFirstHint')}
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isCarousel}
              onChange={(e) => setForm({ ...form, isCarousel: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium">{tr('pe.topThen')}</span>
              <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                {tr('pe.topThenHint')}
              </span>
            </span>
          </label>
        </div>
    </>
  )
}
