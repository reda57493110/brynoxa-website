/** Admin → Profit → Courier tab: what the courier charges per delivered / returned parcel. Used by pages/admin/Profit.tsx. */
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Panel } from '@/components/admin/Panel'
import { toast } from '@/store/toastStore'
import type { ProfitReport } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { parseAmount } from './profitFormat'

export function CourierTab({ r }: { r: ProfitReport }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [delivered, setDelivered] = useState(String(r.courierCosts.delivered || ''))
  const [returned, setReturned] = useState(String(r.courierCosts.returned || ''))
  useEffect(() => {
    setDelivered(String(r.courierCosts.delivered || ''))
    setReturned(String(r.courierCosts.returned || ''))
  }, [r.courierCosts.delivered, r.courierCosts.returned])
  const d = parseAmount(delivered)
  const ret = parseAmount(returned)
  const save = useMutation({
    mutationFn: () => adminApi.profit.setCourier({ delivered: d ?? 0, returned: ret ?? 0 }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-profit'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      toast.success(tr('money.cou.saved'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <Panel
      title={tr('money.cou.title')}
      description={tr('money.cou.desc')}
    >
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <Input
          label={tr('money.cou.delivered')}
          inputMode="decimal"
          placeholder={tr('money.cou.ph', { n: 35 })}
          value={delivered}
          onChange={(e) => setDelivered(e.target.value)}
          error={d === undefined ? tr('money.ed.min0') : undefined}
        />
        <Input
          label={tr('money.cou.returned')}
          inputMode="decimal"
          placeholder={tr('money.cou.ph', { n: 15 })}
          value={returned}
          onChange={(e) => setReturned(e.target.value)}
          error={ret === undefined ? tr('money.ed.min0') : undefined}
        />
      </div>
      <p className="text-xs text-[var(--fg-muted)]">
        {tr('money.cou.hint')}
      </p>
      <Button loading={save.isPending} disabled={d === undefined || ret === undefined} onClick={() => save.mutate()}>
        {tr('money.cou.save')}
      </Button>
    </Panel>
  )
}
