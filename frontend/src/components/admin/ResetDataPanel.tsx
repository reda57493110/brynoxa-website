import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api, { getErrorMessage } from '@/api/client'
import { Panel } from '@/components/admin/Panel'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toastStore'
import type { ApiResponse } from '@/types'
import { useAdminT } from '@/store/adminLangStore'
import { at, type AdminKey } from '@/i18n/admin'

type Group = 'catalog' | 'inventory' | 'orders' | 'customers' | 'money' | 'marketing' | 'messages' | 'history'
type Preview = { word: string; groups: Record<Group, Record<string, number>> }

/** The repository's backup page (GitHub → Actions → Database backup) */
export const BACKUP_URL = 'https://github.com/reda57493110/brynoxa-website/actions/workflows/backup.yml'

const GROUPS: { id: Group; title: string; what: string; needs?: Group }[] = [
  { id: 'catalog', get title() { return at('ppl.rd.g.catalog') }, get what() { return at('ppl.rd.w.catalog') } },
  { id: 'inventory', get title() { return at('ppl.rd.g.inventory') }, get what() { return at('ppl.rd.w.inventory') }, needs: 'catalog' },
  { id: 'orders', get title() { return at('ppl.rd.g.orders') }, get what() { return at('ppl.rd.w.orders') } },
  { id: 'customers', get title() { return at('ppl.rd.g.customers') }, get what() { return at('ppl.rd.w.customers') }, needs: undefined },
  { id: 'money', get title() { return at('ppl.rd.g.money') }, get what() { return at('ppl.rd.w.money') } },
  { id: 'marketing', get title() { return at('ppl.rd.g.marketing') }, get what() { return at('ppl.rd.w.marketing') } },
  { id: 'messages', get title() { return at('ppl.rd.g.messages') }, get what() { return at('ppl.rd.w.messages') } },
  { id: 'history', get title() { return at('ppl.rd.g.history') }, get what() { return at('ppl.rd.w.history') } },
]

/** Names of the counted things the server sends ("1 return", not "1 returns"): ppl.rd.one.* / ppl.rd.many.* */
const COUNTED = new Set(['products', 'wishlists', 'reviews', 'movements', 'units', 'receipts', 'returns', 'repairs', 'orders', 'deposits', 'notifications', 'emails', 'customers', 'blocked', 'pushSubscriptions', 'expenses', 'campaigns', 'pushCampaigns', 'social', 'newsletter', 'newsletters', 'messages', 'history'])
const countText = (k: string, n: number) =>
  COUNTED.has(k) ? at(`ppl.rd.${n === 1 ? 'one' : 'many'}.${k}` as AdminKey, { count: n }) : `${n} ${k}`

/** Groups that go with another one: stock with products, orders with customers */
const forced = (chosen: Set<Group>) => {
  const out = new Set(chosen)
  if (out.has('catalog')) out.add('inventory')
  if (out.has('customers')) out.add('orders')
  return out
}

/**
 * Admin → Security → "Empty the test data" (owner only): before the shop opens, removes test
 * products, orders, customers… group by group, with the numbers shown first. Settings, design,
 * staff, categories, brands and coupons stay. Needs a backup tick, the owner's password and the
 * word EMPTY. Server: services/resetData.service.ts.
 */
export function ResetDataPanel() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [chosen, setChosen] = useState<Set<Group>>(new Set(['catalog', 'orders', 'customers', 'money', 'marketing', 'messages']))
  const [backedUp, setBackedUp] = useState(false)
  const [password, setPassword] = useState('')
  const [word, setWord] = useState('')
  const preview = useQuery({
    queryKey: ['admin-reset-preview'],
    queryFn: async () => (await api.get<ApiResponse<Preview>>('/admin/reset-data')).data.data,
  })
  const groups = forced(chosen)
  const total = (g: Group) => Object.values(preview.data?.groups[g] ?? {}).reduce((a, n) => a + n, 0)
  const ready = backedUp && password.length > 0 && word.trim() === (preview.data?.word ?? 'EMPTY') && groups.size > 0

  const run = useMutation({
    mutationFn: async () =>
      (await api.post<ApiResponse<{ groups: Group[]; removed: Record<string, number> }>>('/admin/reset-data', { groups: [...groups], password, confirm: word.trim() })).data.data,
    onSuccess: (r) => {
      const n = Object.values(r.removed).reduce((a, x) => a + x, 0)
      toast.success(tr('ppl.rd.done', { count: n }))
      setPassword('')
      setWord('')
      setBackedUp(false)
      qc.invalidateQueries()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  return (
    <Panel
      title={tr('ppl.rd.title')}
      description={tr('ppl.rd.desc')}
    >
      {preview.isLoading ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="grid gap-2 sm:grid-cols-2">
            {GROUPS.map((g) => {
              const on = groups.has(g.id)
              const locked = !chosen.has(g.id) && on // added because another group needs it
              const counts = preview.data?.groups[g.id] ?? {}
              return (
                <li key={g.id}>
                  <label
                    className={cn(
                      'flex h-full cursor-pointer gap-2.5 rounded-xl border p-3 transition',
                      on ? 'border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]' : 'border-[var(--border)]',
                      locked && 'cursor-default'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={locked}
                      onChange={() =>
                        setChosen((cur) => {
                          const next = new Set(cur)
                          if (next.has(g.id)) next.delete(g.id)
                          else next.add(g.id)
                          return next
                        })
                      }
                      className="mt-0.5 size-4 shrink-0 accent-[var(--danger)]"
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-semibold">{g.title}</span>
                        <span className="text-xs tabular-nums text-[var(--fg-muted)]">{total(g.id) === 1 ? tr('ppl.rd.item') : tr('ppl.rd.items', { count: total(g.id) })}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">{g.what}</span>
                      <span className="mt-1 block text-[11px] text-[var(--fg-muted)]">
                        {Object.entries(counts)
                          .filter(([, n]) => n > 0)
                          .map(([k, n]) => countText(k, n))
                          .join(' · ') || tr('ppl.rd.empty')}
                      </span>
                      {locked ? <span className="mt-1 block text-[11px] font-medium text-[var(--danger)]">{tr('ppl.rd.goesWith', { group: g.id === 'inventory' ? tr('ppl.rd.g.catalog') : tr('ppl.rd.g.customers') })}</span> : null}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>

          {/* 1 · Backup first */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 p-3">
            <p className="text-sm font-semibold">{tr('ppl.rd.backupTitle')}</p>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              GitHub → Actions → Database backup → <strong>Run workflow</strong>{tr('ppl.rd.backupHelp')}
            </p>
            <a href={BACKUP_URL} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text)] hover:underline">
              {tr('ppl.rd.openBackup')} <SiteIcon name="external" size={11} />
            </a>
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={backedUp} onChange={(e) => setBackedUp(e.target.checked)} className="size-4 accent-[var(--brand)]" />
              {tr('ppl.rd.backedUp')}
            </label>
          </div>

          {/* 2 · Password and the word */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={tr('ppl.rd.password')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Input
              label={tr('ppl.rd.typeWord', { word: preview.data?.word ?? 'EMPTY' })}
              value={word}
              onChange={(e) => setWord(e.target.value)}
              autoComplete="off"
              placeholder={preview.data?.word ?? 'EMPTY'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="danger" disabled={!ready} loading={run.isPending} onClick={() => run.mutate()}>
              <SiteIcon name="trash" size={15} />
              {groups.size === 1 ? tr('ppl.rd.emptyOne') : tr('ppl.rd.emptyMany', { count: groups.size })}
            </Button>
            <span className="text-xs text-[var(--fg-muted)]">{tr('ppl.rd.noUndo')}</span>
          </div>
        </div>
      )}
    </Panel>
  )
}
