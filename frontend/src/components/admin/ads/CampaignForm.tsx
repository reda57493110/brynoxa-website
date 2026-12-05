/** Add / edit form of an ad campaign — shown in a window on Admin → Ads & campaigns (pages/admin/Ads.tsx) */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { toast } from '@/store/toastStore'
import { AD_KINDS, AD_PLATFORMS, AD_PLATFORM_LABEL, type AdKind, type AdPlatform } from '@/lib/adTracking'
import type { AdCampaign, AdCampaignPayload } from '@/types/ads'
import { useAdminT } from '@/store/adminLangStore'
import { copy, linkOf, today } from './adsHelpers'

type FormState = {
  name: string
  platform: AdPlatform
  kind: AdKind
  landingPath: string
  startDate: string
  endDate: string
  budget: string
  notes: string
}

const EMPTY: FormState = { name: '', platform: 'facebook', kind: 'paid', landingPath: '/', startDate: today(), endDate: '', budget: '', notes: '' }

const formOf = (c: AdCampaign): FormState => ({
  name: c.name,
  platform: c.platform,
  kind: c.kind,
  landingPath: c.landingPath || '/',
  startDate: c.startDate,
  endDate: c.endDate,
  budget: c.budget === null ? '' : String(c.budget),
  notes: c.notes,
})

/** Add / edit a campaign */
export function CampaignForm({ editing, onClose }: { editing: AdCampaign | null; onClose: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [form, setForm] = useState<FormState>(editing ? formOf(editing) : EMPTY)
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }))

  const budget = form.budget.trim() === '' ? undefined : Number(form.budget)
  const errors = {
    name: form.name.trim().length > 0 && form.name.trim().length < 2 ? tr('money.ads.err.name') : undefined,
    landingPath: form.landingPath && !/^\/(?!\/)\S*$/.test(form.landingPath.trim()) ? tr('money.ads.err.path') : undefined,
    budget: budget !== undefined && (!Number.isFinite(budget) || budget < 0) ? tr('money.ads.err.budget') : undefined,
    endDate: form.startDate && form.endDate && form.endDate < form.startDate ? tr('money.ads.err.end') : undefined,
  }
  const valid = form.name.trim().length >= 2 && !Object.values(errors).some(Boolean)

  const save = useMutation({
    mutationFn: () => {
      const payload: AdCampaignPayload = {
        name: form.name.trim(),
        platform: form.platform,
        kind: form.kind,
        landingPath: form.landingPath.trim() || '/',
        startDate: form.startDate,
        endDate: form.endDate,
        notes: form.notes.trim(),
        ...(budget !== undefined ? { budget } : {}),
      }
      return editing ? adminApi.ads.update(editing._id, payload) : adminApi.ads.create(payload)
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-ads'] })
      toast.success(editing ? tr('money.ads.saved') : tr('money.ads.added'))
      if (!editing) void copy(linkOf(res.data.data))
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate()
      }}
    >
      <div className="col-span-2">
        <Input label={tr('money.ads.name')} value={form.name} maxLength={120} placeholder={tr('money.ads.namePh')} onChange={(e) => set('name', e.target.value)} error={errors.name} required />
      </div>
      <Select
        label={tr('money.ads.platform')}
        value={form.platform}
        onChange={(e) => set('platform', e.target.value as AdPlatform)}
        options={AD_PLATFORMS.map((p) => ({ value: p, label: AD_PLATFORM_LABEL[p] }))}
      />
      <Select
        label={tr('money.ads.type')}
        value={form.kind}
        onChange={(e) => set('kind', e.target.value as AdKind)}
        options={AD_KINDS.map((k) => ({ value: k, label: tr(k === 'paid' ? 'money.adKind.paid' : 'money.adKind.organic') }))}
      />
      <Input label={tr('money.ads.starts')} type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
      <Input label={tr('money.ads.ends')} type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} error={errors.endDate} />
      {form.kind === 'paid' ? (
        <Input
          label={tr('money.ads.budget')}
          type="number"
          min={0}
          step="any"
          value={form.budget}
          onChange={(e) => set('budget', e.target.value)}
          error={errors.budget}
        />
      ) : null}
      <div className={form.kind === 'paid' ? '' : 'col-span-2'}>
        <Input
          label={tr('money.ads.page')}
          value={form.landingPath}
          maxLength={300}
          placeholder="/"
          onChange={(e) => set('landingPath', e.target.value)}
          error={errors.landingPath}
        />
      </div>
      <div className="col-span-2">
        <Textarea label={tr('money.ads.notes')} rows={2} maxLength={1000} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder={tr('money.ads.notesPh')} />
      </div>
      {editing ? (
        <p className="col-span-2 text-[11px] text-[var(--fg-muted)]">{tr('money.ads.editHint')}</p>
      ) : (
        <p className="col-span-2 text-[11px] text-[var(--fg-muted)]">{tr('money.ads.newHint')}</p>
      )}
      <div className="col-span-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr('money.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          {editing ? tr('money.save') : tr('money.ads.addCampaign')}
        </Button>
      </div>
    </form>
  )
}
