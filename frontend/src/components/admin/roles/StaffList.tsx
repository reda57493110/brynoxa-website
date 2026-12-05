/** Staff members of Admin → Roles (pages/admin/Roles.tsx): cards on phones, table on tablet / desktop. The page owns the requests and confirmations. */
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { formatDate } from '@/lib/format'
import { useAdminT } from '@/store/adminLangStore'
import type { User } from '@/types'
import { AccessChips } from './AccessChips'
import { ASSIGNABLE_ROLES, ROLE_OPTIONS, roleText, type AssignableRole } from './roleRules'

function initials(name?: string, email?: string) {
  const source = (name || email || '?').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || source[0].toUpperCase()
}

type VerifyAction = { id: string; action: 'resend' | 'mark' }

function RoleSelect({
  u,
  isMe,
  changeRolePending,
  askRoleChange,
}: {
  u: User
  isMe: boolean
  changeRolePending: boolean
  askRoleChange: (user: User, role: AssignableRole) => void
}) {
  const tr = useAdminT()
  return (
    <Select
      aria-label={tr('ppl.roles.roleOf', { name: u.name || u.email })}
      className="h-9 rounded-lg px-2.5 text-sm"
      value={u.role}
      disabled={isMe || changeRolePending}
      onChange={(e) => askRoleChange(u, e.target.value as AssignableRole)}
      options={ROLE_OPTIONS}
    />
  )
}

function Person({
  u,
  isMe,
  onSetPassword,
  verifyPending,
  onVerify,
}: {
  u: User
  isMe: boolean
  onSetPassword: (user: User) => void
  verifyPending: boolean
  onVerify: (v: VerifyAction) => void
}) {
  const tr = useAdminT()
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[11px] font-semibold">
        {initials(u.name, u.email)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {u.name || '—'}
          {isMe ? <span className="ms-1 text-xs font-normal text-[var(--fg-muted)]">{tr('ppl.roles.you')}</span> : null}
        </p>
        <p className="truncate text-xs text-[var(--fg-muted)]">{u.email}</p>
        {u.role !== 'admin' ? (
          <button
            type="button"
            className="text-[11px] font-medium text-[var(--brand-text)] hover:underline"
            onClick={() => onSetPassword(u)}
          >
            {tr('ppl.roles.setPassword')}
          </button>
        ) : null}
        {u.emailVerified === false ? (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            <span className="font-medium text-[var(--warning)]">{tr('ppl.roles.notVerified')}</span>
            <button
              type="button"
              className="font-medium text-[var(--brand-text)] hover:underline disabled:opacity-50"
              disabled={verifyPending}
              onClick={() => onVerify({ id: u._id, action: 'resend' })}
            >
              {tr('ppl.roles.resend')}
            </button>
            <button
              type="button"
              className="font-medium text-[var(--brand-text)] hover:underline disabled:opacity-50"
              disabled={verifyPending}
              onClick={() => onVerify({ id: u._id, action: 'mark' })}
            >
              {tr('ppl.roles.markVerified')}
            </button>
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function StaffList({
  items,
  allStaffCount,
  meId,
  changeRolePending,
  askRoleChange,
  removePending,
  removingId,
  removeStaff,
  onSetPassword,
  verifyPending,
  onVerify,
}: {
  items: User[]
  allStaffCount: number
  meId: string | undefined
  changeRolePending: boolean
  askRoleChange: (user: User, role: AssignableRole) => void
  removePending: boolean
  removingId: string | undefined
  removeStaff: (user: User) => void
  onSetPassword: (user: User) => void
  verifyPending: boolean
  onVerify: (v: VerifyAction) => void
}) {
  const tr = useAdminT()
  const roleLabel = (role: string) => roleText(role)
  const personProps = { onSetPassword, verifyPending, onVerify }
  const selectProps = { changeRolePending, askRoleChange }

  return (
    <>
      {/* Phones */}
      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] md:hidden">
        {items.map((u) => {
          const isMe = String(meId) === String(u._id)
          return (
            <li key={u._id} className="min-w-0 space-y-2 px-3 py-2.5">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <Person u={u} isMe={isMe} {...personProps} />
                <Badge variant="brand" className="shrink-0">
                  {roleLabel(u.role)}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <RoleSelect u={u} isMe={isMe} {...selectProps} />
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 text-[var(--danger)]"
                  disabled={isMe || removePending}
                  loading={removePending && removingId === u._id}
                  onClick={() => removeStaff(u)}
                >
                  {tr('ppl.roles.remove')}
                </Button>
              </div>
              <p className="text-[11px] text-[var(--fg-muted)]">{tr('ppl.roles.joinedOn', { date: u.createdAt ? formatDate(u.createdAt) : '—' })}</p>
            </li>
          )
        })}
        {!items.length ? (
          <li className="px-4 py-6 text-center text-sm text-[var(--fg-muted)]">
            {allStaffCount ? tr('ppl.roles.noMatch') : tr('ppl.roles.none')}
          </li>
        ) : null}
      </ul>

      {/* Tablet / desktop */}
      <div className="hidden min-w-0 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] md:block">
        <table className="w-full min-w-[680px] text-start text-sm">
          <thead className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
            <tr>
              <th className="px-3 py-2 font-medium">{tr('ppl.roles.staff')}</th>
              <th className="w-44 px-3 py-2 font-medium">{tr('ppl.roles.role')}</th>
              <th className="px-3 py-2 font-medium">{tr('ppl.roles.canOpen')}</th>
              <th className="px-3 py-2 font-medium">{tr('ppl.roles.joined')}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((u) => {
              const isMe = String(meId) === String(u._id)
              return (
                <tr key={u._id} className="hover:bg-[var(--bg-muted)]">
                  <td className="max-w-[16rem] px-3 py-2">
                    <Person u={u} isMe={isMe} {...personProps} />
                  </td>
                  <td className="px-3 py-2">
                    <RoleSelect u={u} isMe={isMe} {...selectProps} />
                  </td>
                  <td className="px-3 py-2">
                    {(ASSIGNABLE_ROLES as string[]).includes(u.role) ? <AccessChips role={u.role as AssignableRole} /> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-[var(--fg-muted)]">{u.createdAt ? formatDate(u.createdAt) : '—'}</td>
                  <td className="px-3 py-2 text-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[var(--danger)]"
                      disabled={isMe || removePending}
                      loading={removePending && removingId === u._id}
                      onClick={() => removeStaff(u)}
                    >
                      {tr('ppl.roles.remove')}
                    </Button>
                  </td>
                </tr>
              )
            })}
            {!items.length ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-[var(--fg-muted)]">
                  {allStaffCount ? tr('ppl.roles.noMatch') : tr('ppl.roles.none')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  )
}
