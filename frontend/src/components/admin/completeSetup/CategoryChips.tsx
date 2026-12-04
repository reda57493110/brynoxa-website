/** Category filter chips of the "Complete your setup" editor (pages/admin/CompleteSetupAdmin.tsx, MainProductPicker). */
import { useQuery } from '@tanstack/react-query'
import { categoriesApi } from '@/api/categoriesApi'
import { cn } from '@/lib/cn'
import type { Category } from '@/types'
import { useAdminT } from '@/store/adminLangStore'

/** "All · Laptops · Monitors…" — pick a category to list all its products. */
export function CategoryChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const tr = useAdminT()
  const cats = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => (await categoriesApi.list(true)).data.data,
    staleTime: 5 * 60_000,
  })
  const list = (cats.data as Category[] | undefined) ?? []
  if (!list.length) return null
  const chip = (active: boolean) =>
    cn(
      'h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition',
      active
        ? 'border-transparent bg-[var(--brand)] text-[var(--brand-fg)]'
        : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]'
    )
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button type="button" className={chip(!value)} onClick={() => onChange('')}>
        {tr('pe.cs.all')}
      </button>
      {list.map((c) => (
        <button key={c._id} type="button" className={chip(value === c._id)} onClick={() => onChange(value === c._id ? '' : c._id)}>
          {c.name}
        </button>
      ))}
    </div>
  )
}
