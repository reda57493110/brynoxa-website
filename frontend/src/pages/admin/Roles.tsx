import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage, restoreSession } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Spinner } from '@/components/ui/Spinner'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Panel } from '@/components/admin/Panel'
import { Modal } from '@/components/ui/Modal'
import { TeamActivity } from '@/components/admin/TeamActivity'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import { hasPermission, type Permission, type StaffRole } from '@/lib/permissions'
import { useAdminT } from '@/store/adminLangStore'
import { at, type AdminKey } from '@/i18n/admin'
import { toast } from '@/store/toastStore'
import { useAuthStore } from '@/store/authStore'
import type { User } from '@/types'

/** Hireable roles only — Owner is fixed and never assignable from this page. */
type AssignableRole = Exclude<StaffRole, 'admin'>
const ASSIGNABLE_ROLES: AssignableRole[] = ['orders', 'catalog', 'support', 'marketing']

// Same minimum as the server for staff accounts
const STAFF_PASSWORD_MIN = 12

/** Role name in the admin language (role.* keys of i18n/admin.ts). */
const roleText = (role: string) => at(`role.${role}` as AdminKey)

const ROLE_OPTIONS = ASSIGNABLE_ROLES.map((value) => ({
  value,
  get label() { return roleText(value) },
}))

/**
 * Admin areas and the permissions behind them. What a role can do is read from ROLE_PERMISSIONS
 * (lib/permissions.ts, mirrored on the server), so this list never drifts from the real rules.
 */
const AREAS: { label: string; view: Permission; edit?: Permission; extra?: { perm: Permission; text: string } }[] = [
  { get label() { return at('ppl.area.orders') }, view: 'orders:read', edit: 'orders:write' },
  { get label() { return at('ppl.area.customers') }, view: 'customers:read', edit: 'customers:write' },
  { get label() { return at('ppl.area.products') }, view: 'products:read', edit: 'products:write', extra: { perm: 'products:delete', get text() { return at('ppl.area.delete') } } },
  { get label() { return at('ppl.area.inventory') }, view: 'inventory:write', edit: 'inventory:write', extra: { perm: 'inventory:approve', get text() { return at('ppl.area.approvals') } } },
  { get label() { return at('ppl.area.inbox') }, view: 'messages', edit: 'messages' },
  { get label() { return at('ppl.area.coupons') }, view: 'coupons', edit: 'coupons' },
  { get label() { return at('ppl.area.push') }, view: 'push', edit: 'push' },
]

function roleAccess(role: AssignableRole) {
  return AREAS.filter((a) => hasPermission(role, a.view)).map((a) => ({
    label: a.label,
    viewOnly: !a.edit || !hasPermission(role, a.edit),
    extra: a.extra && hasPermission(role, a.extra.perm) ? a.extra.text : undefined,
  }))
}

function AccessChips({ role, className }: { role: AssignableRole; className?: string }) {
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

function initials(name?: string, email?: string) {
  const source = (name || email || '?').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || source[0].toUpperCase()
}

export function Roles() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const me = useAuthStore((s) => s.user)
  const [page, setPage] = useState(1)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'orders' as AssignableRole,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<User | null>(null)
  const [roleChange, setRoleChange] = useState<{ user: User; role: AssignableRole } | null>(null)
  const [roleFilter, setRoleFilter] = useState<AssignableRole | ''>('')
  const [search, setSearch] = useState('')

  const staff = useQuery({
    queryKey: ['admin-users', { page, role: 'staff' }],
    queryFn: async () => {
      const res = await adminApi.users.list({
        limit: 50,
        page,
        role: 'staff',
      })
      return { items: res.data.data, meta: res.data.meta }
    },
  })

  const createUser = useMutation({
    mutationFn: async () => {
      const token = useAuthStore.getState().accessToken ?? (await restoreSession(true))
      if (!token) {
        throw new Error(tr('ppl.roles.sessionExpired'))
      }
      return adminApi.users.create({
        name: form.name.trim() || undefined,
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      })
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      qc.invalidateQueries({ queryKey: ['team-activity'] })
      qc.invalidateQueries({ queryKey: ['admin-customers'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      const created = res.data.data
      const label = roleText(created.role)
      if (created.emailVerified === false) {
        toast.success(
          created.verificationSent
            ? tr('ppl.roles.createdVerify', { role: label, email: created.email })
            : tr('ppl.roles.createdNoEmail', { role: label })
        )
      } else {
        toast.success(tr('ppl.roles.created', { role: label }))
      }
      setForm({ name: '', email: '', password: '', role: 'orders' })
      setShowPassword(false)
    },
    onError: async (e) => {
      // The email already has a customer account (e.g. staff that was removed): offer to give it the role
      const code = (e as { response?: { data?: { code?: string } } }).response?.data?.code
      if (code === 'EXISTING_ACCOUNT') {
        const email = form.email.trim().toLowerCase()
        try {
          const found = (await adminApi.users.list({ q: email, role: 'all', limit: 5 })).data.data.find((u) => u.email.toLowerCase() === email)
          if (found) {
            setExistingAccount({ user: found, role: form.role })
            return
          }
        } catch {
          // fall back to the message below
        }
      }
      toast.error(getErrorMessage(e))
    },
  })

  const [existingAccount, setExistingAccount] = useState<{ user: User; role: AssignableRole } | null>(null)
  const giveRole = useMutation({
    mutationFn: (v: { user: User; role: AssignableRole }) => adminApi.users.setRole(v.user._id, v.role),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      qc.invalidateQueries({ queryKey: ['team-activity'] })
      setExistingAccount(null)
      setForm({ name: '', email: '', password: '', role: 'orders' })
      toast.success(tr('ppl.roles.roleGiven', { email: v.user.email, role: roleText(v.role) }))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: AssignableRole }) => adminApi.users.setRole(id, role),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success(tr('ppl.roles.updated'))
      setRoleChange(null)
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  // Staff cannot change their own password: the owner sets it here
  const [passwordFor, setPasswordFor] = useState<User | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const setPassword = useMutation({
    mutationFn: (v: { id: string; password: string }) => adminApi.users.setPassword(v.id, v.password),
    onSuccess: () => {
      toast.success(tr('ppl.roles.pwSaved', { name: passwordFor?.name || passwordFor?.email || '' }))
      setPasswordFor(null)
      setNewPassword('')
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  // A staff member who did not get the verification email
  const verifyEmail = useMutation({
    mutationFn: (v: { id: string; action: 'resend' | 'mark' }) => adminApi.users.verifyEmail(v.id, v.action),
    onSuccess: (res, v) => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success(v.action === 'mark' ? tr('ppl.roles.canSignIn', { email: res.data.data.email }) : tr('ppl.roles.resent', { email: res.data.data.email }))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const removeRole = useMutation({
    mutationFn: (id: string) => adminApi.users.setRole(id, 'customer'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      qc.invalidateQueries({ queryKey: ['team-activity'] })
      qc.invalidateQueries({ queryKey: ['admin-customers'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      toast.success(tr('ppl.roles.removed'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const allStaff = useMemo(() => (staff.data?.items ?? []).filter((u) => u.role !== 'admin'), [staff.data])
  const owners = (staff.data?.items ?? []).filter((u) => u.role === 'admin').length
  const countFor = (role: AssignableRole) => allStaff.filter((u) => u.role === role).length
  const items = allStaff.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false
    const q = search.trim().toLowerCase()
    return !q || `${u.name} ${u.email}`.toLowerCase().includes(q)
  })

  const onCreate = (e: FormEvent) => {
    e.preventDefault()
    if (!form.email.trim() || !form.email.includes('@')) {
      toast.error(tr('ppl.roles.badEmail'))
      return
    }
    if (form.password.length < STAFF_PASSWORD_MIN) {
      toast.error(tr('ppl.roles.pwMin', { min: STAFF_PASSWORD_MIN }))
      return
    }
    createUser.mutate()
  }

  const removeStaff = (user: User) => {
    if (user.role === 'admin') {
      toast.error(tr('ppl.roles.ownerFixed'))
      return
    }
    if (String(me?._id) === String(user._id)) {
      toast.error(tr('ppl.roles.notSelf'))
      return
    }
    setRemoveTarget(user)
  }

  const askRoleChange = (user: User, role: AssignableRole) => {
    if (role !== user.role) setRoleChange({ user, role })
  }

  const roleLabel = (role: string) => roleText(role)

  const RoleSelect = ({ u, isMe }: { u: User; isMe: boolean }) => (
    <Select
      aria-label={tr('ppl.roles.roleOf', { name: u.name || u.email })}
      className="h-9 rounded-lg px-2.5 text-sm"
      value={u.role}
      disabled={isMe || changeRole.isPending}
      onChange={(e) => askRoleChange(u, e.target.value as AssignableRole)}
      options={ROLE_OPTIONS}
    />
  )

  const Person = ({ u, isMe }: { u: User; isMe: boolean }) => (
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
            onClick={() => {
              setPasswordFor(u)
              setNewPassword('')
              setShowNewPassword(false)
            }}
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
              disabled={verifyEmail.isPending}
              onClick={() => verifyEmail.mutate({ id: u._id, action: 'resend' })}
            >
              {tr('ppl.roles.resend')}
            </button>
            <button
              type="button"
              className="font-medium text-[var(--brand-text)] hover:underline disabled:opacity-50"
              disabled={verifyEmail.isPending}
              onClick={() => verifyEmail.mutate({ id: u._id, action: 'mark' })}
            >
              {tr('ppl.roles.markVerified')}
            </button>
          </p>
        ) : null}
      </div>
    </div>
  )

  return (
    <div className="min-w-0 space-y-4">
      <h1 className="font-display text-lg font-semibold tracking-tight sm:text-xl">{tr('ppl.roles.title')}</h1>

      <TeamActivity />

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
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

        <Panel title={tr('ppl.roles.newTitle')} description={tr('ppl.roles.newDesc')}>
          <form onSubmit={onCreate} className="grid min-w-0 gap-3 sm:grid-cols-2">
            <Input
              label={tr('ppl.roles.nameOpt')}
              placeholder={tr('ppl.roles.fullName')}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              autoComplete="off"
            />
            <Select
              label={tr('ppl.roles.role')}
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as AssignableRole }))}
              options={ROLE_OPTIONS}
            />
            <Input
              label={tr('ppl.col.email')}
              type="email"
              name="staff-email"
              placeholder="name@example.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
              autoComplete="off"
            />
            <div className="relative">
              <Input
                label={tr('ppl.roles.password')}
                type={showPassword ? 'text' : 'password'}
                name="staff-password"
                placeholder={tr('ppl.roles.atLeast', { min: STAFF_PASSWORD_MIN })}
                minLength={STAFF_PASSWORD_MIN}
                error={form.password && form.password.length < STAFF_PASSWORD_MIN ? tr('ppl.roles.atLeast', { min: STAFF_PASSWORD_MIN }) : undefined}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required
                autoComplete="new-password"
                className="pe-14"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute end-2 top-[2.1rem] rounded px-1.5 py-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                aria-label={showPassword ? tr('ppl.roles.hidePw') : tr('ppl.roles.showPw')}
              >
                {showPassword ? tr('ppl.roles.hide') : tr('ppl.roles.show')}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:col-span-2">
              <Button type="submit" className="w-full sm:w-auto" loading={createUser.isPending}>
                <SiteIcon name="plus" size={16} /> {tr('ppl.roles.create')}
              </Button>
              <AccessChips role={form.role} className="text-[var(--fg-muted)]" />
            </div>
          </form>
        </Panel>
      </div>

      <section className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            {tr('ppl.roles.staff')}
            <span className="text-xs font-normal text-[var(--fg-muted)]">
              {roleFilter ? `${items.length} ${roleText(roleFilter).toLowerCase()}` : tr('ppl.roles.total', { count: allStaff.length })}
            </span>
            {roleFilter ? (
              <button type="button" className="text-xs font-normal text-[var(--brand-text)] hover:underline" onClick={() => setRoleFilter('')}>
                {tr('ppl.roles.showAll')}
              </button>
            ) : null}
          </h2>
          {allStaff.length > 5 ? (
            <div className="relative w-full sm:w-64">
              <SiteIcon name="search" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
              <input
                type="search"
                aria-label={tr('ppl.roles.searchAria')}
                placeholder={tr('ppl.roles.searchPh')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-input)] ps-8 pe-2.5 text-sm text-[var(--fg)] outline-none ring-brand"
              />
            </div>
          ) : null}
        </div>

        {staff.isLoading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" />
          </div>
        ) : staff.isError ? (
          <QueryErrorState onRetry={() => staff.refetch()} />
        ) : (
          <>
            {/* Phones */}
            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] md:hidden">
              {items.map((u) => {
                const isMe = String(me?._id) === String(u._id)
                return (
                  <li key={u._id} className="min-w-0 space-y-2 px-3 py-2.5">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <Person u={u} isMe={isMe} />
                      <Badge variant="brand" className="shrink-0">
                        {roleLabel(u.role)}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <RoleSelect u={u} isMe={isMe} />
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 text-[var(--danger)]"
                        disabled={isMe || removeRole.isPending}
                        loading={removeRole.isPending && removeRole.variables === u._id}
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
                  {allStaff.length ? tr('ppl.roles.noMatch') : tr('ppl.roles.none')}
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
                    const isMe = String(me?._id) === String(u._id)
                    return (
                      <tr key={u._id} className="hover:bg-[var(--bg-muted)]">
                        <td className="max-w-[16rem] px-3 py-2">
                          <Person u={u} isMe={isMe} />
                        </td>
                        <td className="px-3 py-2">
                          <RoleSelect u={u} isMe={isMe} />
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
                            disabled={isMe || removeRole.isPending}
                            loading={removeRole.isPending && removeRole.variables === u._id}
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
                        {allStaff.length ? tr('ppl.roles.noMatch') : tr('ppl.roles.none')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <Pagination page={page} pages={staff.data?.meta?.pages || 1} onChange={setPage} />
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(roleChange)}
        title={roleChange ? tr('ppl.roles.changeTitle', { name: roleChange.user.name || roleChange.user.email, role: roleText(roleChange.role) }) : ''}
        description={
          roleChange
            ? tr('ppl.roles.changeDesc', {
                areas: roleAccess(roleChange.role)
                  .map((a) => `${a.label}${a.viewOnly ? ` (${tr('ppl.roles.viewOnly')})` : ''}`)
                  .join(', '),
              })
            : ''
        }
        confirmLabel={tr('ppl.roles.changeRole')}
        loading={changeRole.isPending}
        onClose={() => setRoleChange(null)}
        onConfirm={() => roleChange && changeRole.mutate({ id: roleChange.user._id, role: roleChange.role })}
      />

      <Modal open={Boolean(passwordFor)} onClose={() => setPasswordFor(null)} title={tr('ppl.roles.pwTitle', { name: passwordFor?.name || passwordFor?.email || '' })} size="sm">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (passwordFor && newPassword.length >= STAFF_PASSWORD_MIN) setPassword.mutate({ id: passwordFor._id, password: newPassword })
          }}
        >
          <p className="text-sm text-[var(--fg-muted)]">
            {tr('ppl.roles.pwHelp', { min: STAFF_PASSWORD_MIN })}
          </p>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{tr('ppl.roles.newPw')}</span>
            <span className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={STAFF_PASSWORD_MIN}
                maxLength={100}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-input)] ps-3.5 pe-16 outline-none ring-brand"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute end-2 top-1/2 -translate-y-1/2 px-2 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                {showNewPassword ? tr('ppl.roles.hide') : tr('ppl.roles.show')}
              </button>
            </span>
            {newPassword && newPassword.length < STAFF_PASSWORD_MIN ? (
              <span className="text-xs text-[var(--danger)]">{tr('ppl.roles.moreChars', { count: STAFF_PASSWORD_MIN - newPassword.length })}</span>
            ) : null}
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setPasswordFor(null)}>
              {tr('ppl.cancel')}
            </Button>
            <Button type="submit" loading={setPassword.isPending} disabled={newPassword.length < STAFF_PASSWORD_MIN}>
              {tr('ppl.roles.savePw')}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(existingAccount)}
        title={tr('ppl.roles.existsTitle')}
        description={
          existingAccount
            ? tr('ppl.roles.existsDesc', { name: existingAccount.user.name || existingAccount.user.email, role: roleText(existingAccount.role) })
            : ''
        }
        confirmLabel={tr('ppl.roles.giveRole')}
        loading={giveRole.isPending}
        onClose={() => setExistingAccount(null)}
        onConfirm={() => existingAccount && giveRole.mutate(existingAccount)}
      />
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={tr('ppl.roles.removeTitle')}
        description={removeTarget ? tr('ppl.roles.removeDesc', { name: removeTarget.name || removeTarget.email }) : ''}
        confirmLabel={tr('ppl.roles.removeAccess')}
        loading={removeRole.isPending}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) {
            removeRole.mutate(removeTarget._id, {
              onSuccess: () => setRemoveTarget(null),
            })
          }
        }}
      />
    </div>
  )
}
