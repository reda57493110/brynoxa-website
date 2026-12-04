/** Section titles, invisible jump targets and the sticky jump bar of the admin product form (pages/admin/ProductForm.tsx). */
import { useAdminT } from '@/store/adminLangStore'
import type { AdminKey } from '@/i18n/admin'

const FORM_SECTIONS: { id: string; label: AdminKey }[] = [
  { id: 'pf-basics', label: 'pe.sec.basics' },
  { id: 'pf-pricing', label: 'pe.sec.pricing' },
  { id: 'pf-photos', label: 'pe.sec.photos' },
  { id: 'pf-specs', label: 'pe.sec.specs' },
  { id: 'pf-versions', label: 'pe.sec.versions' },
  { id: 'pf-description', label: 'pe.sec.description' },
  { id: 'pf-more', label: 'pe.sec.more' },
  { id: 'pf-visibility', label: 'pe.sec.visibility' },
]

/** Section title inside the form grid (jump target). */
export function FormSection({ id, title }: { id: string; title: string }) {
  return (
    <h2
      id={id}
      className="scroll-mt-28 border-t border-[var(--border)] pt-4 font-display text-sm font-semibold first:border-t-0 first:pt-0 sm:col-span-2 sm:text-base"
    >
      {title}
    </h2>
  )
}

/** Invisible jump target for blocks that already carry their own title. */
export function FormAnchor({ id }: { id: string }) {
  return <div id={id} aria-hidden="true" className="-mb-4 scroll-mt-28 sm:col-span-2" />
}

/** Sticky row of section shortcuts for the long product form. */
export function FormJumpBar({ hasVersions }: { hasVersions: boolean }) {
  const tr = useAdminT()
  return (
    <nav
      aria-label={tr('pe.formSections')}
      className="sticky top-14 z-20 -mx-3 flex gap-1.5 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg)]/95 px-3 py-2 backdrop-blur [scrollbar-width:none] sm:top-16 sm:mx-0 sm:rounded-xl sm:border sm:px-2 [&::-webkit-scrollbar]:hidden"
    >
      {FORM_SECTIONS.filter((s) => hasVersions || s.id !== 'pf-versions').map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => {
            const el = document.getElementById(s.id)
            if (!el) return
            const offset = window.innerWidth >= 640 ? 136 : 112 // top bar + this bar
            window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' })
          }}
          className="h-8 shrink-0 rounded-full border border-[var(--border)] px-3 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--brand)] hover:text-[var(--fg)]"
        >
          {tr(s.label)}
        </button>
      ))}
    </nav>
  )
}
