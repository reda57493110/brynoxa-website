import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Input } from '@/components/ui/Input'
import { SocialGlyph } from '@/components/contact/BrandIcons'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { toast } from '@/store/toastStore'
import { GA_ID_RX, META_PIXEL_RX, TIKTOK_PIXEL_RX } from '@/lib/analytics'
import type { StoreSettings } from '@/types'
import type { AdminKey } from '@/i18n/admin'
import { SaveBar, SettingsCard } from './SettingsUi'
import { useReportDirty } from './dirty'
import { useAdminT } from '@/store/adminLangStore'

type Form = { metaPixelId: string; tiktokPixelId: string; gaMeasurementId: string }
const formOf = (s?: StoreSettings): Form => ({
  metaPixelId: s?.tracking?.metaPixelId ?? '',
  tiktokPixelId: s?.tracking?.tiktokPixelId ?? '',
  gaMeasurementId: s?.tracking?.gaMeasurementId ?? '',
})
const tidy = (v: string) => v.trim().replace(/\s+/g, '')
const cleaned = (f: Form): Form => ({
  metaPixelId: tidy(f.metaPixelId),
  tiktokPixelId: tidy(f.tiktokPixelId).toUpperCase(),
  gaMeasurementId: tidy(f.gaMeasurementId).toUpperCase(),
})

const ROWS: { key: keyof Form; label: AdminKey; icon: string; placeholder: string; rx: RegExp; error: AdminKey; where: AdminKey }[] = [
  {
    key: 'metaPixelId',
    label: 'set.tk.metaLabel',
    icon: 'facebook',
    placeholder: '1234567890123456',
    rx: META_PIXEL_RX,
    error: 'set.tk.metaErr',
    where: 'set.tk.metaWhere',
  },
  {
    key: 'tiktokPixelId',
    label: 'set.tk.tiktokLabel',
    icon: 'tiktok',
    placeholder: 'CABCD1234EFGH5678IJK',
    rx: TIKTOK_PIXEL_RX,
    error: 'set.tk.tiktokErr',
    where: 'set.tk.tiktokWhere',
  },
  {
    key: 'gaMeasurementId',
    label: 'set.tk.gaLabel',
    icon: 'google',
    placeholder: 'G-AB12CD34EF',
    rx: GA_ID_RX,
    error: 'set.tk.gaErr',
    where: 'set.tk.gaWhere',
  },
]

/**
 * Admin → Settings → Tracking codes: the ids of the ad platforms' pixels. The shop then tells them
 * about visits, products viewed, carts, checkouts and orders, so the ads reach people who buy.
 */
export function TrackingSettings({ settings }: { settings?: StoreSettings }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [form, setForm] = useState<Form>(() => formOf(settings))
  const reset = useCallback(() => setForm(formOf(settings)), [settings])
  useEffect(reset, [reset])

  const next = cleaned(form)
  const errors = Object.fromEntries(ROWS.map((r) => [r.key, next[r.key] && !r.rx.test(next[r.key]) ? tr(r.error) : undefined])) as Partial<Record<keyof Form, string>>
  const invalid = Object.values(errors).some(Boolean)
  const dirty = Boolean(settings) && JSON.stringify(next) !== JSON.stringify(cleaned(formOf(settings)))
  useReportDirty('tracking', dirty)

  const save = useMutation({
    mutationFn: () => adminApi.settings.update({ tracking: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
      toast.success(tr('set.tk.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <SettingsCard
      title={tr('set.tk.title')}
      description={tr('set.tk.desc')}
      footer={<SaveBar dirty={dirty} saving={save.isPending} invalid={invalid} error={invalid ? tr('set.tk.fixIds') : undefined} onReset={reset} onSave={() => save.mutate()} />}
    >
      <div className="space-y-4">
        {ROWS.map((r) => (
          <div key={r.key} className="flex items-start gap-2.5">
            <span className="mt-7 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--fg-muted)]">
              {r.icon === 'google' ? <SiteIcon name="sliders" size={14} /> : <SocialGlyph id={r.icon} size={14} />}
            </span>
            <div className="min-w-0 flex-1">
              <Input
                label={tr(r.label)}
                placeholder={r.placeholder}
                value={form[r.key]}
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setForm((f) => ({ ...f, [r.key]: e.target.value }))}
                error={errors[r.key]}
              />
              <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
                {next[r.key] && !errors[r.key] ? (
                  <span className="font-medium text-[var(--success)]">{tr('set.tk.loaded')} · </span>
                ) : null}
                {tr('set.tk.where', { where: tr(r.where) })}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-[var(--bg-muted)] p-3 text-xs text-[var(--fg-muted)]">
        <p className="font-medium text-[var(--fg)]">{tr('set.tk.good')}</p>
        <ul className="mt-1 list-disc space-y-0.5 ps-4">
          <li>{tr('set.tk.note1')}</li>
          <li>{tr('set.tk.note2')}</li>
          <li>{tr('set.tk.note3')}</li>
          <li>
            {tr('set.tk.note4')}{' '}
            <Link to="/admin/ads" className="font-medium text-[var(--brand-text)] hover:underline">
              {tr('set.tk.note4Link')}
            </Link>
            .
          </li>
        </ul>
      </div>
    </SettingsCard>
  )
}
