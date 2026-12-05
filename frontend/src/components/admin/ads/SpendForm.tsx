/** "Add spending" form of an ad campaign — shown in a window on Admin → Ads & campaigns (pages/admin/Ads.tsx) */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/store/toastStore'
import { formatCurrency } from '@/lib/format'
import type { AdCampaign } from '@/types/ads'
import { useAdminT } from '@/store/adminLangStore'
import { today } from './adsHelpers'

/** Record money paid to the platform (counts in Profit too) */
export function SpendForm({ campaign, onClose }: { campaign: AdCampaign; onClose: () => void }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState(today())
  const [note, setNote] = useState('')
  const n = Number(amount)
  const valid = amount !== '' && Number.isFinite(n) && n > 0 && /^\d{4}-\d{2}-\d{2}$/.test(day)
  const add = useMutation({
    mutationFn: () => adminApi.ads.addSpend(campaign._id, { amount: n, day, note: note.trim() || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ads'] })
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      toast.success(tr('money.ads.spendAdded', { amount: formatCurrency(n), name: campaign.name }))
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) add.mutate()
      }}
    >
      <Input label={tr('money.amountDh')} type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus required />
      <Input label={tr('money.ads.day')} type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} required />
      <div className="col-span-2">
        <Input label={tr('money.ads.note')} value={note} maxLength={300} placeholder={tr('money.ads.notePh')} onChange={(e) => setNote(e.target.value)} />
      </div>
      <p className="col-span-2 text-[11px] text-[var(--fg-muted)]">{tr('money.ads.spendHint')}</p>
      <div className="col-span-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr('money.cancel')}
        </Button>
        <Button type="submit" loading={add.isPending} disabled={!valid}>
          {tr('money.ads.addSpending')}
        </Button>
      </div>
    </form>
  )
}
