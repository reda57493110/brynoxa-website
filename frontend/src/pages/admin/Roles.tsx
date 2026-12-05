import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage, restoreSession } from '@/api/client'
import { Spinner } from '@/components/ui/Spinner'
import { Pagination } from '@/components/ui/Pagination'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { TeamActivity } from '@/components/admin/TeamActivity'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { RoleAccessPanel } from '@/components/admin/roles/RoleAccessPanel'
import { NewStaffPanel } from '@/components/admin/roles/NewStaffPanel'
import { StaffList } from '@/components/admin/roles/StaffList'
import { StaffPasswordModal } from '@/components/admin/roles/StaffPasswordModal'
import { STAFF_PASSWORD_MIN, roleAccess, roleText, type AssignableRole } from '@/components/admin/roles/roleRules'
import { useAdminT } from '@/store/adminLangStore'
import { toast } from '@/store/toastStore'
import { useAuthStore } from '@/store/authStore'
import type { User } from '@/types'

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


  const openSetPassword = (u: User) => {
    setPasswordFor(u)
    setNewPassword('')
    setShowNewPassword(false)
  }

  return (
    <div className="min-w-0 space-y-4">
      <h1 className="font-display text-lg font-semibold tracking-tight sm:text-xl">{tr('ppl.roles.title')}</h1>

      <TeamActivity />

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <RoleAccessPanel owners={owners} roleFilter={roleFilter} setRoleFilter={setRoleFilter} countFor={countFor} />

        <NewStaffPanel
          form={form}
          setForm={setForm}
          showPassword={showPassword}
          setShowPassword={setShowPassword}
          onCreate={onCreate}
          creating={createUser.isPending}
        />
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
            <StaffList
              items={items}
              allStaffCount={allStaff.length}
              meId={me?._id}
              changeRolePending={changeRole.isPending}
              askRoleChange={askRoleChange}
              removePending={removeRole.isPending}
              removingId={removeRole.variables}
              removeStaff={removeStaff}
              onSetPassword={openSetPassword}
              verifyPending={verifyEmail.isPending}
              onVerify={(v) => verifyEmail.mutate(v)}
            />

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

      <StaffPasswordModal
        passwordFor={passwordFor}
        onClose={() => setPasswordFor(null)}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        showNewPassword={showNewPassword}
        setShowNewPassword={setShowNewPassword}
        saving={setPassword.isPending}
        onSave={(v) => setPassword.mutate(v)}
      />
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
