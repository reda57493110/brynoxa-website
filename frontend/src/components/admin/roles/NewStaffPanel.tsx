/** "New staff account" form panel of Admin → Roles (pages/admin/Roles.tsx); the page owns the form state and the create request. */
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { Panel } from '@/components/admin/Panel'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useAdminT } from '@/store/adminLangStore'
import { AccessChips } from './AccessChips'
import { ROLE_OPTIONS, STAFF_PASSWORD_MIN, type AssignableRole } from './roleRules'

export type NewStaffForm = { name: string; email: string; password: string; role: AssignableRole }

export function NewStaffPanel({
  form,
  setForm,
  showPassword,
  setShowPassword,
  onCreate,
  creating,
}: {
  form: NewStaffForm
  setForm: Dispatch<SetStateAction<NewStaffForm>>
  showPassword: boolean
  setShowPassword: Dispatch<SetStateAction<boolean>>
  onCreate: (e: FormEvent) => void
  creating: boolean
}) {
  const tr = useAdminT()
  return (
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
          <Button type="submit" className="w-full sm:w-auto" loading={creating}>
            <SiteIcon name="plus" size={16} /> {tr('ppl.roles.create')}
          </Button>
          <AccessChips role={form.role} className="text-[var(--fg-muted)]" />
        </div>
      </form>
    </Panel>
  )
}
