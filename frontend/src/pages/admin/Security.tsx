import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '@/api/authApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { useAuthStore } from '@/store/authStore'
import { toast } from '@/store/toastStore'
import { ResetDataPanel } from '@/components/admin/ResetDataPanel'
import { useAdminT } from '@/store/adminLangStore'
import { brandName } from '@/lib/brand'

const MIN_PASSWORD = 12

/** Runs one action with its own busy / error state, so each form reports its own result. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

function TwoStepPanel() {
  const tr = useAdminT()
  const user = useAuthStore((s) => s.user)!
  const setUser = useAuthStore((s) => s.setUser)
  const [setup, setSetup] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null)
  const [code, setCode] = useState('')
  const { busy, error, run } = useAction()

  const startSetup = (rotate = false) =>
    run(async () => {
      setCode('')
      setSetup((await authApi.setupMfa(rotate)).data.data)
    })


  return (
    <Panel
      title={tr('ppl.sec.mfaTitle')}
      description={tr('ppl.sec.mfaDesc')}
      actions={<Badge variant={user.mfaEnabled ? 'success' : 'warning'}>{user.mfaEnabled ? tr('ppl.sec.on') : tr('ppl.sec.off')}</Badge>}
    >
      {!user.mfaEnabled && !setup ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void startSetup()} loading={busy}>
            {tr('ppl.sec.setup')}
          </Button>
          <p className="text-xs text-[var(--fg-muted)]">{tr('ppl.sec.worksWith')}</p>
        </div>
      ) : null}

      {setup && !user.mfaEnabled ? (
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
          <img
            src={setup.qrCodeDataUrl}
            alt={tr('ppl.sec.qrAlt')}
            className="h-44 w-44 rounded-xl border border-[var(--border)] bg-white p-2"
          />
          <div className="min-w-0 space-y-3">
            <ol className="list-decimal space-y-1 ps-5 text-sm text-[var(--fg-muted)]">
              <li>{tr('ppl.sec.step1', { brand: brandName() })}</li>
              <li>{tr('ppl.sec.step2')}</li>
              <li>{tr('ppl.sec.step3')}</li>
            </ol>
            <code className="block break-all rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs">{setup.secret}</code>
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                void run(async () => {
                  await authApi.verifyMfaSetup(code.trim(), setup.secret)
                  setSetup(null)
                  setCode('')
                  setUser({ ...user, mfaEnabled: true })
                  toast.success(tr('ppl.sec.isOn'))
                })
              }}
            >
              <div className="max-w-[12rem]">
                <Input
                  label={tr('ppl.sec.code')}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={busy} disabled={code.length !== 6}>
                  {tr('ppl.sec.verifyOn')}
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => void startSetup(true)}>
                  {tr('ppl.sec.newQr')}
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => setSetup(null)}>
                  {tr('ppl.cancel')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {user.mfaEnabled ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await authApi.disableMfa(code.trim())
              setCode('')
              setUser({ ...user, mfaEnabled: false })
              toast.success(tr('ppl.sec.isOff'))
            })
          }}
        >
          <div className="max-w-sm">
            <Input
              label={tr('ppl.sec.codeOff')}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="one-time-code"
              placeholder={tr('ppl.sec.codePh')}
              required
            />
          </div>
          <Button type="submit" variant="danger" loading={busy} disabled={!code.trim()}>
            {tr('ppl.sec.turnOff')}
          </Button>
        </form>
      ) : null}

      {error ? (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </Panel>
  )
}

function PasswordPanel() {
  const tr = useAdminT()
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const { busy, error, run } = useAction()

  const tooShort = newPassword.length > 0 && newPassword.length < MIN_PASSWORD
  const mismatch = confirmPassword.length > 0 && confirmPassword !== newPassword
  const ready = currentPassword && newPassword.length >= MIN_PASSWORD && newPassword === confirmPassword

  return (
    <Panel title={tr('ppl.roles.password')} description={tr('ppl.sec.pwDesc')}>
      <form
        className="grid max-w-md gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          void run(async () => {
            await authApi.changePassword({ currentPassword, newPassword })
            toast.success(tr('ppl.sec.pwChanged'))
            logout()
            navigate('/login', { replace: true })
          })
        }}
      >
        <Input
          label={tr('ppl.sec.currentPw')}
          type="password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
        <Input
          label={tr('ppl.roles.newPw')}
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          required
          error={tooShort ? tr('ppl.roles.atLeast', { min: MIN_PASSWORD }) : undefined}
        />
        <Input
          label={tr('ppl.sec.confirmPw')}
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          required
          error={mismatch ? tr('ppl.sec.mismatch') : undefined}
        />
        {error ? (
          <p className="text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
        <div>
          <Button type="submit" loading={busy} disabled={!ready}>
            {tr('ppl.sec.changePw')}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

export function Security() {
  const tr = useAdminT()
  const user = useAuthStore((s) => s.user)
  if (!user) return null

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader title={tr('ppl.sec.title')} description={tr('ppl.sec.signedInAs', { email: user.email })} />
      <TwoStepPanel />
      <PasswordPanel />
      {/* Owner only (the server checks it again) */}
      {user.role === 'admin' ? <ResetDataPanel /> : null}
    </div>
  )
}
