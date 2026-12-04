/** Admin product form (pages/admin/ProductForm.tsx): short and full description, plus the optional French and Arabic texts. */
import { Textarea } from '@/components/ui/Textarea'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useAdminT } from '@/store/adminLangStore'
import { FormSection } from './ProductFormNav'
import type { ProductFormState, SetProductForm } from './productFormData'

export function ProductDescriptionSection({ form, setForm }: { form: ProductFormState; setForm: SetProductForm }) {
  const tr = useAdminT()
  return (
    <>
        <FormSection id="pf-description" title={tr('pe.descOptional')} />
        <div className="sm:col-span-2">
          <Textarea
            label={tr('pe.shortDesc')}
            rows={2}
            placeholder={tr('pe.shortDescPh')}
            value={form.shortDescription}
            onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Textarea
            label={tr('pe.fullDesc')}
            rows={5}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        {(['fr', 'ar'] as const).map((lang) => {
          const text = form.translations[lang]
          const filled = Boolean(text.description.trim() || text.shortDescription.trim())
          const setText = (patch: Partial<typeof text>) =>
            setForm((f) => ({ ...f, translations: { ...f.translations, [lang]: { ...f.translations[lang], ...patch } } }))
          return (
            <details
              key={lang}
              open={filled}
              className="group sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 open:bg-transparent"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-sm font-semibold">
                    {lang === 'fr' ? tr('pe.frDesc') : tr('pe.arDesc')}
                    {filled ? <span className="ms-2 text-xs font-medium text-[var(--brand-text)]">✓ {tr('pe.added')}</span> : null}
                  </span>
                  <span className="block text-xs text-[var(--fg-muted)]">
                    {lang === 'fr'
                      ? tr('pe.frDescHint')
                      : tr('pe.arDescHint')}
                  </span>
                </span>
                <SiteIcon name="chevron-down" size={16} className="shrink-0 text-[var(--fg-muted)] transition group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 border-t border-[var(--border)] p-4" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
                <Textarea
                  label={lang === 'fr' ? 'Description courte' : 'وصف قصير'}
                  rows={2}
                  value={text.shortDescription}
                  onChange={(e) => setText({ shortDescription: e.target.value })}
                />
                <Textarea
                  label={lang === 'fr' ? 'Description complète' : 'الوصف الكامل'}
                  rows={5}
                  value={text.description}
                  onChange={(e) => setText({ description: e.target.value })}
                />
              </div>
            </details>
          )
        })}
    </>
  )
}
