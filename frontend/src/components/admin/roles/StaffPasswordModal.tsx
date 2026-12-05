/** Window where the owner sets a staff member's password (Admin → Roles, pages/admin/Roles.tsx); the page owns the state and the save request. */
import type { Dispatch, SetStateAction } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAdminT } from '@/store/adminLangStore'
import type { User } from '@/types'
import { STAFF_PASSWORD_MIN } from './roleRules'

export function StaffPasswordModal({
  passwordFor,
  onClose,
  newPassword,
  setNewPassword,
  showNewPassword,
  setShowNewPassword,
  saving,
  onSave,
}: {
  passwordFor: User | null
  onClose: () => void
  newPassword: string
  setNewPassword: Dispatch<SetStateAction<string>>
  showNewPassword: boolean
  setShowNewPassword: Dispatch<SetStateAction<boolean>>
  saving: boolean
  onSave: (v: { id: string; password: string }) => void
}) {
  const tr = useAdminT()
  return (
    <Modal open={Boolean(passwordFor)} onClose={onClose} title={tr('ppl.roles.pwTitle', { name: passwordFor?.name || passwordFor?.email || '' })} size="sm">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (passwordFor && newPassword.length >= STAFF_PASSWORD_MIN) onSave({ id: passwordFor._id, password: newPassword })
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
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr('ppl.cancel')}
          </Button>
          <Button type="submit" loading={saving} disabled={newPassword.length < STAFF_PASSWORD_MIN}>
            {tr('ppl.roles.savePw')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
