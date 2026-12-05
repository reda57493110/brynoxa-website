/** "Who can open what" panel of Admin → Roles (pages/admin/Roles.tsx): Owner line plus one row per role, click a row to filter the staff list. */
import { Panel } from '@/components/admin/Panel'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { cn } from '@/lib/cn'
import { useAdminT } from '@/store/adminLangStore'
import { AccessChips } from './AccessChips'
import { ASSIGNABLE_ROLES, roleText, type AssignableRole } from './roleRules'

export function RoleAccessPanel({
  owners,
  roleFilter,
  setRoleFilter,
  countFor,
}: {
  owners: number
  roleFilter: AssignableRole | ''
  setRoleFilter: (role: AssignableRole | '') => void
  countFor: (role: AssignableRole) => number
}) {
  const tr = useAdminT()
  return (
    <Panel title={tr('ppl.roles.accessTitle')} description={tr('ppl.roles.accessDesc')}>
      <ul className="-my-1 divide-y divide-[var(--border)]">
        <li className="flex items-center justify-between gap-3 py-2">
          <span className="flex items-center gap-2 text-sm font-medium">
            <SiteIcon name="shield" size={14} className="text-[var(--brand)]" />
            {tr('role.admin')}
          </span>
          <span className="text-end text-xs text-[var(--fg-muted)]">
            {tr('ppl.roles.ownerAccess')}{owners ? ` · ${owners}` : ''}
          </span>
        </li>
        {ASSIGNABLE_ROLES.map((r) => {
          const active = roleFilter === r
          return (
            <li key={r}>
              <button
                type="button"
                onClick={() => setRoleFilter(active ? '' : r)}
                aria-pressed={active}
                className={cn(
                  '-mx-2 flex w-[calc(100%+1rem)] min-w-0 flex-col gap-1.5 rounded-lg px-2 py-2 text-start sm:flex-row sm:items-center sm:justify-between',
                  active ? 'bg-[color-mix(in_srgb,var(--brand)_10%,transparent)]' : 'hover:bg-[var(--bg-muted)]'
                )}
              >
                <span className="flex shrink-0 items-center gap-2 text-sm font-medium">
                  {roleText(r)}
                  <span className="rounded-full bg-[var(--bg-muted)] px-1.5 text-[11px] font-normal tabular-nums text-[var(--fg-muted)]">
                    {countFor(r)}
                  </span>
                </span>
                <AccessChips role={r} className="sm:justify-end" />
              </button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
