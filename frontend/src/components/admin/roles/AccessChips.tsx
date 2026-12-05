/** Small chips listing the admin areas a role can open (Admin → Roles: access list, new staff form, staff table). */
import { cn } from '@/lib/cn'
import { at } from '@/i18n/admin'
import { roleAccess, type AssignableRole } from './roleRules'

export function AccessChips({ role, className }: { role: AssignableRole; className?: string }) {
  return (
    <span className={cn('flex flex-wrap gap-1', className)}>
      {roleAccess(role).map((a) => (
        <span
          key={a.label}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] leading-none"
        >
          {a.label}
          {a.viewOnly ? <span className="text-[var(--fg-muted)]">· {at('ppl.area.view')}</span> : null}
          {a.extra ? <span className="text-[var(--fg-muted)]">· {a.extra}</span> : null}
        </span>
      ))}
    </span>
  )
}
