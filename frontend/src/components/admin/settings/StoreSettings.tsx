import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useDepositMethods } from '@/hooks/useDepositMethods'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { toast } from '@/store/toastStore'
import { formatDateTime } from '@/lib/format'
import type { DepositMethod, DepositMethodType, StoreSettings } from '@/types'
import { DEFAULT_ATM_CODES, STEP_PLACEHOLDERS, defaultSteps, depositSteps } from '@/lib/depositSteps'
import { Button } from '@/components/ui/Button'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { uploadApi } from '@/api/uploadApi'
import { prepareImageForUpload } from '@/lib/prepareImage'
import { Spinner } from '@/components/ui/Spinner'
import { DEFAULT_LOGO, DEFAULT_STORE_NAME } from '@/lib/brand'
import { loadLocale, translate } from '@/i18n'
import { SaveBar, SettingsCard } from './SettingsUi'
import { useReportDirty } from './dirty'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function useSaveSettings(message: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<StoreSettings>) => adminApi.settings.update(patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
      toast.success(message)
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
}

type Taglines = { en: string; fr: string; ar: string }
const TAGLINE_LANGS: { id: keyof Taglines; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'Français' },
  { id: 'ar', name: 'العربية' },
]

/**
 * Store identity (name, logo, slogan in 3 languages) and support email. The name, logo and slogan
 * are shown all over the shop (header, menus, footer, page titles, legal pages, delivery slips,
 * emails) as soon as they are saved.
 */
export function GeneralSettings({ settings }: { settings?: StoreSettings }) {
  const tr = useAdminT()
  const saved = settings?.storeName || DEFAULT_STORE_NAME
  const savedEmail = settings?.supportEmail || ''
  const savedLogo = settings?.branding?.logo || ''
  const savedTag: Taglines = { en: settings?.branding?.tagline?.en || '', fr: settings?.branding?.tagline?.fr || '', ar: settings?.branding?.tagline?.ar || '' }
  const [storeName, setStoreName] = useState(saved)
  const [supportEmail, setSupportEmail] = useState(savedEmail)
  const [logo, setLogo] = useState(savedLogo)
  const [tagline, setTagline] = useState<Taglines>(savedTag)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // The built-in French / Arabic slogans (shown as hints) live in dictionaries loaded on demand
  const [, setLangsReady] = useState(false)
  useEffect(() => {
    void Promise.all([loadLocale('fr'), loadLocale('ar')]).then(() => setLangsReady(true))
  }, [])
  const savedTagKey = JSON.stringify(savedTag)
  useEffect(() => setStoreName(saved), [saved])
  useEffect(() => setSupportEmail(savedEmail), [savedEmail])
  useEffect(() => setLogo(savedLogo), [savedLogo])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setTagline(JSON.parse(savedTagKey) as Taglines), [savedTagKey])
  const save = useSaveSettings(tr('set.gen.saved'))

  const tagTrim: Taglines = { en: tagline.en.trim(), fr: tagline.fr.trim(), ar: tagline.ar.trim() }
  const dirty =
    storeName.trim() !== saved ||
    supportEmail.trim() !== savedEmail ||
    logo !== savedLogo ||
    JSON.stringify(tagTrim) !== savedTagKey
  const error = !storeName.trim()
    ? tr('set.gen.nameRequired')
    : supportEmail.trim() && !EMAIL_RX.test(supportEmail.trim())
      ? tr('set.gen.emailInvalid')
      : undefined
  useReportDirty('general', dirty)

  const pickLogo = async (file: File) => {
    setUploading(true)
    try {
      const { blob, filename } = await prepareImageForUpload(file)
      setLogo((await uploadApi.image(blob, filename)).data.data.url)
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setUploading(false)
    }
  }

  const name = storeName.trim() || DEFAULT_STORE_NAME
  const shownLogo = logo || DEFAULT_LOGO

  return (
    <SettingsCard
      title={tr('set.gen.title')}
      description={tr('set.gen.desc')}
      footer={
        <SaveBar
          dirty={dirty}
          saving={save.isPending || uploading}
          invalid={Boolean(error) || uploading}
          error={dirty ? error : undefined}
          onReset={() => {
            setStoreName(saved)
            setSupportEmail(savedEmail)
            setLogo(savedLogo)
            setTagline(savedTag)
          }}
          onSave={() =>
            save.mutate({
              storeName: storeName.trim(),
              supportEmail: supportEmail.trim(),
              branding: { logo, tagline: tagTrim },
            })
          }
        />
      }
    >
      {/* What customers see at the top of every page */}
      <div className="mb-5 overflow-hidden rounded-xl border border-[var(--border)] bg-[#080B0E]">
        <p className="border-b border-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/50">{tr('set.gen.preview')}</p>
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="inline-flex h-10 w-10 shrink-0 overflow-hidden rounded-[0.7rem] bg-[#080B0E] ring-1 ring-[rgb(0_194_255_/_0.28)]">
            <img src={shownLogo} alt="" className="h-full w-full object-cover" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-display text-xl font-bold tracking-tight text-white">
              {name.slice(0, -1)}
              <span className="text-[var(--brand)]">{name.slice(-1)}</span>
            </span>
            <span className="block truncate text-xs text-white/60">{tagTrim.en || translate('en', 'footer.tagline')}</span>
          </span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[10rem_minmax(0,1fr)]">
        <div>
          <p className="mb-1.5 text-sm font-medium">{tr('set.gen.logo')}</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="group relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[#080B0E]"
            aria-label={tr('set.gen.changeLogo')}
          >
            <img src={shownLogo} alt="" className="h-full w-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
              {uploading ? <Spinner /> : tr('set.gen.change')}
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void pickLogo(file)
            }}
          />
          <p className="mt-1.5 text-[11px] text-[var(--fg-muted)]">{tr('set.gen.logoHint')}</p>
          {logo ? (
            <button type="button" onClick={() => setLogo('')} className="mt-1 text-[11px] text-[var(--fg-muted)] underline-offset-2 hover:text-[var(--danger)] hover:underline">
              {tr('set.gen.builtInLogo')}
            </button>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4">
          <Input label={tr('set.gen.storeName')} value={storeName} maxLength={60} onChange={(e) => setStoreName(e.target.value)} />
          <div className="grid gap-3">
            {TAGLINE_LANGS.map((l) => (
              <Input
                key={l.id}
                label={tr('set.gen.slogan', { lang: l.name })}
                dir={l.id === 'ar' ? 'rtl' : 'ltr'}
                value={tagline[l.id]}
                maxLength={120}
                placeholder={translate(l.id, 'footer.tagline')}
                onChange={(e) => setTagline((t) => ({ ...t, [l.id]: e.target.value }))}
              />
            ))}
            <p className="-mt-1 text-[11px] text-[var(--fg-muted)]">{tr('set.gen.sloganHint')}</p>
          </div>
          <Input
            label={tr('set.gen.supportEmail')}
            type="email"
            dir="ltr"
            value={supportEmail}
            maxLength={120}
            placeholder="brynoxa.shop@gmail.com"
            onChange={(e) => setSupportEmail(e.target.value)}
          />
          <p className="-mt-2 text-[11px] text-[var(--fg-muted)]">{tr('set.gen.supportHint')}</p>
          <p className="rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-[11px] text-[var(--fg-muted)]">
            {tr('set.gen.shareHint')}
          </p>
        </div>
      </div>
    </SettingsCard>
  )
}

/** `label` / `placeholder` follow the admin language; `defaultName` (saved as the option's name, shown to customers) stays as before */
const METHOD_TYPES: { value: DepositMethodType; readonly label: string; readonly placeholder: string; defaultName: string }[] = [
  { value: 'bank', get label() { return at('set.pay.typeBank') }, get placeholder() { return at('set.pay.phRib') }, defaultName: 'Bank transfer' },
  { value: 'cashplus', label: 'Cash Plus', get placeholder() { return at('set.pay.phSend') }, defaultName: 'Cash Plus' },
  { value: 'wafacash', label: 'Wafacash', get placeholder() { return at('set.pay.phSend') }, defaultName: 'Wafacash' },
  { value: 'barid', label: 'Barid Cash', get placeholder() { return at('set.pay.phSend') }, defaultName: 'Barid Cash' },
  { value: 'atm', get label() { return at('set.pay.typeAtm') }, get placeholder() { return at('set.pay.phAtm') }, defaultName: 'ATM — cardless withdrawal' },
  { value: 'other', get label() { return at('set.pay.typeOther') }, get placeholder() { return at('set.pay.phOther') }, defaultName: 'Other' },
]
const OTHER_TYPE = METHOD_TYPES[METHOD_TYPES.length - 1]
const MAX_METHODS = 8
const newMethod = (type: DepositMethodType = 'bank'): DepositMethod => ({
  id: Math.random().toString(36).slice(2, 10),
  type,
  name: type === 'bank' ? '' : METHOD_TYPES.find((m) => m.value === type)!.defaultName,
  holder: '',
  account: '',
  note: '',
  steps: '',
  fees: '',
})

/** ATM cardless withdrawal: the codes the customer must send (your labels, up to 4). */
function AtmCodesEditor({ method, onChange }: { method: DepositMethod; onChange: (labels: string[]) => void }) {
  const tr = useAdminT()
  const labels = method.codeLabels?.length ? method.codeLabels : DEFAULT_ATM_CODES
  const set = (i: number, value: string) => onChange(labels.map((l, j) => (j === i ? value : l)))
  return (
    <div className="space-y-2 rounded-xl border border-[var(--border)] p-3 sm:col-span-2">
      <p className="text-sm font-medium">{tr('set.pay.codesTitle')}</p>
      <p className="text-[11px] text-[var(--fg-muted)]">
        {tr('set.pay.codesHint')}
      </p>
      <div className="space-y-1.5">
        {labels.map((label, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-5 text-center text-xs font-bold text-[var(--fg-muted)]">{i + 1}</span>
            <input
              value={label}
              maxLength={40}
              onChange={(e) => set(i, e.target.value)}
              aria-label={tr('set.pay.codeName', { n: i + 1 })}
              className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 text-sm outline-none ring-brand"
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 !px-0 text-[var(--danger)]"
              aria-label={tr('set.pay.removeCode')}
              disabled={labels.length <= 1}
              onClick={() => onChange(labels.filter((_, j) => j !== i))}
            >
              <SiteIcon name="trash" size={13} />
            </Button>
          </div>
        ))}
      </div>
      {labels.length < 4 ? (
        <Button size="sm" variant="outline" onClick={() => onChange([...labels, 'Code'])}>
          <SiteIcon name="plus" size={13} /> {tr('set.pay.addCode')}
        </Button>
      ) : null}
    </div>
  )
}

/** The customer's step-by-step for one payment option: default or written by staff, with a live example. */
function StepsEditor({ method, onChange }: { method: DepositMethod; onChange: (steps: string) => void }) {
  const tr = useAdminT()
  const custom = Boolean(method.steps?.trim())
  const [open, setOpen] = useState(custom)
  // The worked example is long: shown on demand
  const [showExample, setShowExample] = useState(false)
  const example = depositSteps(method, { customer: 'Ahmed', amount: '500 DH', order: 'BRX-20261020-K7M2QX' })
  const insert = (token: string) => onChange(`${method.steps || defaultSteps(method.type)}${(method.steps || '').endsWith('\n') || !method.steps ? '' : ' '}${token}`)

  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{tr('set.pay.steps')}</p>
        <div className="flex gap-3 text-xs">
          {custom ? (
            <button type="button" className="font-medium text-[var(--fg-muted)] hover:underline" onClick={() => onChange('')}>
              {tr('set.pay.defaultSteps')}
            </button>
          ) : null}
          <button
            type="button"
            className="font-medium text-[var(--brand-text)] hover:underline"
            onClick={() => {
              if (!open && !custom) onChange(defaultSteps(method.type))
              setOpen((v) => !v)
            }}
          >
            {open ? tr('set.pay.hideEditor') : tr('set.pay.editSteps')}
          </button>
        </div>
      </div>
      {open ? (
        <>
          <Textarea
            aria-label={tr('set.pay.steps')}
            rows={4}
            maxLength={1500}
            value={method.steps || ''}
            placeholder={defaultSteps(method.type)}
            onChange={(e) => onChange(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--fg-muted)]">{tr('set.pay.oneStep')}</span>
            {STEP_PLACEHOLDERS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => insert(p)}
                className="h-6 rounded-full border border-[var(--border)] px-2 font-mono text-[10px] text-[var(--fg-muted)] hover:border-[var(--brand)] hover:text-[var(--fg)]"
              >
                {p}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <button
        type="button"
        onClick={() => setShowExample((v) => !v)}
        aria-expanded={showExample}
        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        {showExample ? tr('set.pay.hideExample') : tr('set.pay.seeExample')}
        <SiteIcon name="chevron-down" size={12} className={showExample ? 'rotate-180 transition' : 'transition'} />
      </button>
      {showExample ? (
        <div className="rounded-xl bg-[var(--bg-muted)] px-3 py-2">
          <p className="mb-1 text-[11px] font-medium text-[var(--fg-muted)]">
            {tr(custom ? 'set.pay.example' : 'set.pay.exampleDefault')}
          </p>
          <ol className="list-decimal space-y-0.5 ps-4 text-xs">
            {example.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  )
}

/** Deposit payment options (bank, Cash Plus, Wafacash…) and extra instructions, shown on the customer's order. */
export function OrdersSettings() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const current = useDepositMethods()
  const savedText = current.data?.depositInstructions ?? ''
  const savedMethods = useMemo(() => current.data?.depositMethods ?? [], [current.data?.depositMethods])
  const [text, setText] = useState(savedText)
  const [methods, setMethods] = useState<DepositMethod[]>(savedMethods)
  useEffect(() => setText(savedText), [savedText])
  useEffect(() => setMethods(savedMethods), [savedMethods])
  const save = useMutation({
    mutationFn: (payload: { depositMethods: DepositMethod[]; depositInstructions: string }) => adminApi.depositMethods.save(payload),
    onSuccess: (res) => {
      qc.setQueryData(['admin-deposit-methods'], res.data.data)
      toast.success(tr('set.pay.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const dirty = text !== savedText || JSON.stringify(methods) !== JSON.stringify(savedMethods)
  useReportDirty('orders', dirty)

  const patch = (id: string, change: Partial<DepositMethod>) =>
    setMethods((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)))
  const move = (index: number, by: number) =>
    setMethods((list) => {
      const next = [...list]
      const [m] = next.splice(index, 1)
      next.splice(index + by, 0, m)
      return next
    })

  return (
    <SettingsCard
      title={tr('set.pay.title')}
      description={
        <>
          {tr('set.pay.desc')}
          {current.data?.changedAt ? (
            <span className="mt-1 block font-medium text-[var(--fg)]">
              {tr('set.pay.lastChanged', { date: formatDateTime(current.data.changedAt) })}
              {current.data.changedBy ? ` ${tr('set.bp.by', { name: current.data.changedBy })}` : ''}
            </span>
          ) : null}
        </>
      }
      footer={
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          onReset={() => {
            setText(savedText)
            setMethods(savedMethods)
          }}
          onSave={() =>
            save.mutate({
              depositInstructions: text,
              depositMethods: methods.filter((m) => m.name.trim() || m.account.trim()),
            })
          }
        />
      }
    >
      <div className="space-y-3">
        {methods.map((m, i) => {
          const type = METHOD_TYPES.find((t) => t.value === m.type) ?? OTHER_TYPE
          return (
            <div key={m.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[11px] font-bold">{i + 1}</span>
                <select
                  value={m.type}
                  onChange={(e) => patch(m.id, { type: e.target.value as DepositMethodType })}
                  aria-label={tr('set.pay.type')}
                  className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2 text-sm"
                >
                  {METHOD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-2 text-xs" title={tr('set.pay.visibleHint')}>
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={m.visible !== false}
                    onChange={(e) => patch(m.id, { visible: e.target.checked })}
                  />
                  <span className="relative h-5 w-9 rounded-full bg-[var(--border)] transition peer-checked:bg-[var(--success)] after:absolute after:start-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4 rtl:peer-checked:after:-translate-x-4" />
                  <span className="text-[var(--fg-muted)]">{m.visible !== false ? tr('set.pay.visible') : tr('set.pay.hidden')}</span>
                </label>
                <div className="ms-auto flex items-center gap-1">
                  <Button size="sm" variant="ghost" className="h-8 w-8 !px-0" aria-label={tr('set.pay.moveUp')} disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                  <Button size="sm" variant="ghost" className="h-8 w-8 !px-0" aria-label={tr('set.pay.moveDown')} disabled={i === methods.length - 1} onClick={() => move(i, 1)}>↓</Button>
                  <Button size="sm" variant="ghost" className="h-8 w-8 !px-0 text-[var(--danger)]" aria-label={tr('set.pay.remove')} onClick={() => setMethods((list) => list.filter((x) => x.id !== m.id))}>
                    <SiteIcon name="trash" size={14} />
                  </Button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input label={m.type === 'bank' ? tr('set.pay.bankName') : tr('set.pay.nameShown')} value={m.name} maxLength={60} placeholder={m.type === 'bank' ? tr('set.pay.bankPh') : type.label} onChange={(e) => patch(m.id, { name: e.target.value })} />
                <Input label={tr('set.pay.receiver')} value={m.holder} maxLength={80} placeholder={tr('set.pay.receiverPh')} onChange={(e) => patch(m.id, { holder: e.target.value })} />
                <div className="sm:col-span-2">
                  <Input label={m.type === 'bank' ? 'RIB' : tr('set.pay.number')} value={m.account} maxLength={80} dir="ltr" placeholder={type.placeholder} onChange={(e) => patch(m.id, { account: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label={tr('set.pay.fees')}
                    value={m.fees ?? ''}
                    maxLength={160}
                    placeholder={m.type === 'bank' ? tr('set.pay.feesBankPh') : tr('set.pay.feesPh')}
                    onChange={(e) => patch(m.id, { fees: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input label={tr('set.pay.note')} value={m.note} maxLength={300} placeholder={tr('set.pay.notePh')} onChange={(e) => patch(m.id, { note: e.target.value })} />
                </div>
                {m.type === 'atm' ? <AtmCodesEditor method={m} onChange={(codeLabels) => patch(m.id, { codeLabels })} /> : null}
                <StepsEditor method={m} onChange={(steps) => patch(m.id, { steps })} />
              </div>
            </div>
          )
        })}
        {methods.length < MAX_METHODS ? (
          <div className="flex flex-wrap gap-2">
            {METHOD_TYPES.map((t) => (
              <Button key={t.value} size="sm" variant="outline" onClick={() => setMethods((list) => [...list, newMethod(t.value)])}>
                <SiteIcon name="plus" size={13} /> {t.label}
              </Button>
            ))}
          </div>
        ) : null}
        {!methods.length ? (
          <p className="text-xs text-[var(--fg-muted)]">{tr('set.pay.none')}</p>
        ) : null}
      </div>

      <div className="mt-5">
        <Textarea
          label={tr('set.pay.extra')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={tr('set.pay.extraPh')}
        />
        <p className="text-end text-[11px] tabular-nums text-[var(--fg-muted)]">{text.length}/2000</p>
      </div>
    </SettingsCard>
  )
}
