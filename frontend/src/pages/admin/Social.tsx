import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { SOCIAL_LINKS } from '@/lib/site'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { SocialGlyph } from '@/components/contact/BrandIcons'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { toast } from '@/store/toastStore'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { PlatformStats, SocialOverview, SocialPlatform } from '@/types/social'
import { moroccoDay } from '@/lib/moroccoDay'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { at } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

/**
 * Admin → Social media: the followers (and posts) of Facebook, Instagram and TikTok typed by staff
 * once in a while, their growth, and one click to each platform's messages, posts and stats
 * (Meta Business Suite, TikTok Studio).
 */

const LABEL: Record<SocialPlatform, string> = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' }
const COLOR: Record<SocialPlatform, string> = { facebook: '#3b82f6', instagram: '#ec4899', tiktok: '#22d3ee' }

const compact = (n?: number) => (typeof n === 'number' ? new Intl.NumberFormat('en', { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n) : '—')

/** Followers now vs N days ago, from the daily snapshots */
function change(growth: SocialOverview['growth'], platform: SocialPlatform, now: number | undefined, days: number) {
  if (typeof now !== 'number') return null
  const since = moroccoDay(-days)
  const rows = growth.filter((g) => g.platform === platform)
  const then = rows.find((r) => r.day >= since)
  if (!then || then.day === rows[rows.length - 1]?.day) return null
  return now - then.followers
}

function Delta({ value, label }: { value: number | null; label: string }) {
  if (value === null) return null
  return (
    <span className={cn('text-[11px] font-semibold tabular-nums', value > 0 ? 'text-[var(--success)]' : value < 0 ? 'text-[var(--danger)]' : 'text-[var(--fg-muted)]')}>
      {value > 0 ? '+' : ''}
      {compact(value)} <span className="font-normal text-[var(--fg-muted)]">{label}</span>
    </span>
  )
}

/** One account: its last typed numbers; opens its own page */
function AccountCard({ p, growth, profileLink, onOpen }: { p: PlatformStats; growth: SocialOverview['growth']; profileLink?: string; onOpen: () => void }) {
  const tr = useAdminT()
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition hover:border-[var(--brand)]">
      <button type="button" onClick={onOpen} className="flex items-center gap-3 text-start" aria-label={tr('money.so.openAria', { name: LABEL[p.platform] })}>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: COLOR[p.platform] }}>
          <SocialGlyph id={p.platform} size={18} />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{LABEL[p.platform]}</p>
          <p className="truncate text-xs text-[var(--fg-muted)]">{p.typedOn ? tr('money.so.yourNumbers') : tr('money.so.noNumbers')}</p>
        </div>
        <SiteIcon name="chevron-right" size={16} className="ms-auto shrink-0 text-[var(--fg-muted)] rtl:rotate-180" />
      </button>

      {typeof p.followers === 'number' ? (
        <>
          <p className="mt-4 font-display text-3xl font-bold tabular-nums">{compact(p.followers)}</p>
          <p className="text-xs text-[var(--fg-muted)]">{tr('money.so.followers')}{typeof p.posts === 'number' ? tr('money.so.postsCount', { count: compact(p.posts) }) : ''}</p>
          <div className="mt-1 flex flex-wrap gap-x-3">
            <Delta value={change(growth, p.platform, p.followers, 7)} label={tr('money.so.d7')} />
            <Delta value={change(growth, p.platform, p.followers, 30)} label={tr('money.so.d30')} />
          </div>
          <p className="mt-2 text-[11px] text-[var(--fg-muted)]">{tr('money.so.typedOn', { date: p.typedOn ? formatDate(p.typedOn) : '—' })}</p>
        </>
      ) : (
        <p className="mt-4 text-xs text-[var(--fg-muted)]">{tr('money.so.noNumbersHint')}</p>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Button size="sm" onClick={onOpen}>
          {tr('money.so.msgsBtn')}
        </Button>
        {profileLink ? (
          <a href={profileLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] px-3 text-xs font-medium hover:border-[var(--brand)]">
            <SiteIcon name="external" size={12} /> {tr('money.so.open')}
          </a>
        ) : null}
      </div>
    </div>
  )
}

/** Followers per day, one line per platform (from the daily snapshots) */
function GrowthChart({ growth }: { growth: SocialOverview['growth'] }) {
  const tr = useAdminT()
  const days = [...new Set(growth.map((g) => g.day))].sort()
  const platforms = (['facebook', 'instagram', 'tiktok'] as SocialPlatform[]).filter((p) => growth.some((g) => g.platform === p))
  if (days.length < 2) {
    return <p className="text-xs text-[var(--fg-muted)]">{tr('money.so.chartEmpty')}</p>
  }
  const W = 600
  const H = 160
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-3 text-xs">
        {platforms.map((p) => (
          <span key={p} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: COLOR[p] }} /> {LABEL[p]}
          </span>
        ))}
        <span className="text-[var(--fg-muted)]">
          {formatDate(days[0])} → {formatDate(days[days.length - 1])}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label={tr('money.so.chartAria')}>
        {platforms.map((p) => {
          const rows = growth.filter((g) => g.platform === p)
          const min = Math.min(...rows.map((r) => r.followers))
          const max = Math.max(...rows.map((r) => r.followers))
          const span = Math.max(1, max - min)
          // Each platform on its own scale: the shape (growing or not) is what matters
          const pts = rows.map((r) => `${(days.indexOf(r.day) / (days.length - 1)) * W},${H - 8 - ((r.followers - min) / span) * (H - 16)}`)
          return <polyline key={p} points={pts.join(' ')} fill="none" stroke={COLOR[p]} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        })}
      </svg>
      <p className="text-[11px] text-[var(--fg-muted)]">{tr('money.so.scale')}</p>
    </div>
  )
}

/** Official tools of each platform, where messages and full stats already live */
const SHORTCUTS: { group: string; items: { label: string; hint: string; href: string; icon: string }[] }[] = [
  {
    get group() { return at('money.so.gMessages') },
    items: [
      { get label() { return at('money.so.sc.fbInbox') }, hint: 'Meta Business Suite', href: 'https://business.facebook.com/latest/inbox/all', icon: 'facebook' },
      { get label() { return at('money.so.sc.ttMsgs') }, hint: 'TikTok', href: 'https://www.tiktok.com/messages', icon: 'tiktok' },
    ],
  },
  {
    get group() { return at('money.so.gStats') },
    items: [
      { get label() { return at('money.so.sc.fbInsights') }, hint: 'Meta Business Suite', href: 'https://business.facebook.com/latest/insights', icon: 'instagram' },
      { get label() { return at('money.so.sc.ttAnalytics') }, hint: 'TikTok Studio', href: 'https://www.tiktok.com/tiktokstudio/analytics', icon: 'tiktok' },
    ],
  },
  {
    get group() { return at('money.so.gPost') },
    items: [
      { get label() { return at('money.so.sc.plan') }, get hint() { return at('money.so.sc.planHint') }, href: 'https://business.facebook.com/latest/content_calendar', icon: 'facebook' },
      { get label() { return at('money.so.sc.upload') }, hint: 'TikTok Studio', href: 'https://www.tiktok.com/tiktokstudio/upload', icon: 'tiktok' },
    ],
  },
]

function Shortcuts() {
  const tr = useAdminT()
  return (
    <Panel title={tr('money.so.shortcuts')} description={tr('money.so.shortcutsDesc')} compact>
      <div className="grid gap-4 sm:grid-cols-3">
        {SHORTCUTS.map((g) => (
          <div key={g.group} className="min-w-0">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">{g.group}</p>
            <ul className="space-y-1.5">
              {g.items.map((s) => (
                <li key={s.href}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2 transition hover:border-[var(--brand)]"
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)]">
                      <SocialGlyph id={s.icon} size={13} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.label}</span>
                      <span className="block truncate text-[11px] text-[var(--fg-muted)]">{s.hint}</span>
                    </span>
                    <SiteIcon name="external" size={12} className="shrink-0 text-[var(--fg-muted)]" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  )
}

// Today in Morocco time (not UTC)
const todayIso = () => moroccoDay()

/** Update my numbers: followers and posts of each account, for a day (today by default) */
function NumbersDialog({ open, onClose, last }: { open: boolean; onClose: () => void; last: PlatformStats[] }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const [day, setDay] = useState(todayIso())
  const [values, setValues] = useState<Record<SocialPlatform, { followers: string; posts: string }>>({
    facebook: { followers: '', posts: '' },
    instagram: { followers: '', posts: '' },
    tiktok: { followers: '', posts: '' },
  })
  useEffect(() => {
    if (open) setDay(todayIso())
  }, [open])
  const entries = (['facebook', 'instagram', 'tiktok'] as SocialPlatform[])
    .filter((p) => values[p].followers.trim() !== '')
    .map((p) => ({ platform: p, followers: Number(values[p].followers), posts: values[p].posts.trim() === '' ? undefined : Number(values[p].posts) }))
  const bad = entries.some((e) => !Number.isInteger(e.followers) || e.followers < 0 || (e.posts !== undefined && (!Number.isInteger(e.posts) || e.posts < 0)))
  const save = useMutation({
    mutationFn: () => adminApi.social.saveNumbers(day, entries),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-social'] })
      toast.success(tr('money.so.saved'))
      setValues({ facebook: { followers: '', posts: '' }, instagram: { followers: '', posts: '' }, tiktok: { followers: '', posts: '' } })
      onClose()
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <Modal open={open} onClose={onClose} title={tr('money.so.update')}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (entries.length && !bad) save.mutate()
        }}
      >
        <p className="text-xs text-[var(--fg-muted)]">{tr('money.so.dialogHint')}</p>
        <Input label={tr('money.so.day')} type="date" value={day} max={todayIso()} onChange={(e) => setDay(e.target.value)} />
        {(['facebook', 'instagram', 'tiktok'] as SocialPlatform[]).map((p) => {
          const prev = last.find((x) => x.platform === p)
          return (
            <div key={p} className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] items-end gap-2">
              <span className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ background: COLOR[p] }}>
                <SocialGlyph id={p} size={14} />
              </span>
              <Input
                label={tr('money.so.followersOf', { name: LABEL[p] })}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                placeholder={typeof prev?.followers === 'number' ? tr('money.so.last', { n: prev.followers }) : tr('money.so.eg')}
                value={values[p].followers}
                onChange={(e) => setValues((v) => ({ ...v, [p]: { ...v[p], followers: e.target.value } }))}
              />
              <Input
                label={tr('money.so.postsOpt')}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                placeholder={typeof prev?.posts === 'number' ? tr('money.so.last', { n: prev.posts }) : ''}
                value={values[p].posts}
                onChange={(e) => setValues((v) => ({ ...v, [p]: { ...v[p], posts: e.target.value } }))}
              />
            </div>
          )
        })}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr('money.cancel')}
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!entries.length || bad}>
            {tr('money.save')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** The numbers typed so far (to correct a mistake) */
function TypedHistory({ rows }: { rows: SocialOverview['typed'] }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  // Asked first: the figures of that day are gone for good
  const [confirm, setConfirm] = useState<SocialOverview['typed'][number] | null>(null)
  const remove = useMutation({
    mutationFn: (r: { platform: string; day: string }) => adminApi.social.deleteNumbers(r.platform, r.day),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-social'] })
      setConfirm(null)
      toast.success(tr('money.so.removed'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  if (!rows.length) return null
  return (
    <details className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
      <summary className="cursor-pointer font-semibold">{tr('money.so.typed', { count: rows.length })}</summary>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {rows.map((r) => (
          <li key={`${r.platform}-${r.day}`} className="flex items-center gap-3 py-1.5">
            <SocialGlyph id={r.platform} size={13} />
            <span className="w-24 shrink-0 text-xs text-[var(--fg-muted)]">{formatDate(r.day)}</span>
            <span className="min-w-0 flex-1 text-xs tabular-nums">
              {tr('money.so.rowFollowers', { count: compact(r.followers) })}{typeof r.posts === 'number' ? tr('money.so.postsCount', { count: compact(r.posts) }) : ''}
            </span>
            <button
              type="button"
              onClick={() => setConfirm(r)}
              aria-label={tr('money.so.removeAria', { name: LABEL[r.platform], day: r.day })}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
            >
              <SiteIcon name="trash" size={13} />
            </button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm ? tr('money.so.removeTitle', { name: LABEL[confirm.platform], date: formatDate(confirm.day) }) : ''}
        description={tr('money.so.removeDesc')}
        confirmLabel={tr('money.so.remove')}
        loading={remove.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && remove.mutate({ platform: confirm.platform, day: confirm.day })}
      />
    </details>
  )
}

/** Where each account's messages, posts and stats live (opened in a new tab) */
const PLACES: Record<SocialPlatform, { label: string; hint: string; href: string; icon: 'chat' | 'package' | 'sliders' | 'users' | 'mail' }[]> = {
  facebook: [
    { get label() { return at('money.so.pl.messages') }, get hint() { return at('money.so.pl.fbMsgHint') }, href: 'https://business.facebook.com/latest/inbox/messenger', icon: 'chat' },
    { get label() { return at('money.so.pl.comments') }, get hint() { return at('money.so.pl.commentsHint') }, href: 'https://business.facebook.com/latest/inbox/facebook', icon: 'mail' },
    { get label() { return at('money.so.pl.posts') }, get hint() { return at('money.so.pl.fbPostsHint') }, href: 'https://business.facebook.com/latest/posts/published_posts', icon: 'package' },
    { get label() { return at('money.so.pl.stats') }, get hint() { return at('money.so.pl.fbStatsHint') }, href: 'https://business.facebook.com/latest/insights', icon: 'sliders' },
  ],
  instagram: [
    { get label() { return at('money.so.pl.messages') }, get hint() { return at('money.so.pl.igMsgHint') }, href: 'https://business.facebook.com/latest/inbox/instagram_direct', icon: 'chat' },
    { get label() { return at('money.so.pl.comments') }, get hint() { return at('money.so.pl.commentsHint') }, href: 'https://business.facebook.com/latest/inbox/instagram', icon: 'mail' },
    { get label() { return at('money.so.pl.posts') }, get hint() { return at('money.so.pl.igPostsHint') }, href: 'https://business.facebook.com/latest/posts/published_posts', icon: 'package' },
    { get label() { return at('money.so.pl.stats') }, get hint() { return at('money.so.pl.igStatsHint') }, href: 'https://business.facebook.com/latest/insights', icon: 'sliders' },
  ],
  tiktok: [
    { get label() { return at('money.so.pl.messages') }, get hint() { return at('money.so.sc.ttMsgs') }, href: 'https://www.tiktok.com/messages', icon: 'chat' },
    { get label() { return at('money.so.pl.videos') }, get hint() { return at('money.so.pl.ttVideosHint') }, href: 'https://www.tiktok.com/tiktokstudio/content', icon: 'package' },
    { get label() { return at('money.so.pl.stats') }, get hint() { return at('money.so.pl.ttStatsHint') }, href: 'https://www.tiktok.com/tiktokstudio/analytics', icon: 'sliders' },
    { get label() { return at('money.so.sc.upload') }, hint: 'TikTok Studio', href: 'https://www.tiktok.com/tiktokstudio/upload', icon: 'users' },
  ],
}

/** One account: its numbers and growth, and one click to its messages, posts and stats */
function PlatformPage({ p, data, profileLink, onBack, onUpdate }: { p: PlatformStats; data: SocialOverview; profileLink?: string; onBack: () => void; onUpdate: () => void }) {
  const growth = data.growth.filter((g) => g.platform === p.platform)
  const tr = useAdminT()
  const typed = (data.typed ?? []).filter((r) => r.platform === p.platform)
  const link = profileLink
  return (
    <div className="min-w-0 space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--brand-text)] hover:underline">
        <SiteIcon name="arrow-left" size={14} className="rtl:rotate-180" /> {tr('money.so.allAccounts')}
      </button>

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 sm:p-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full text-white" style={{ background: COLOR[p.platform] }}>
          <SocialGlyph id={p.platform} size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold">{LABEL[p.platform]}</h2>
          <p className="text-xs text-[var(--fg-muted)]">{p.typedOn ? tr('money.so.numbersOf', { date: formatDate(p.typedOn) }) : tr('money.so.noNumbersLower')}</p>
        </div>
        <div className="flex gap-6">
          <div>
            <p className="font-display text-2xl font-bold tabular-nums">{compact(p.followers)}</p>
            <p className="text-[11px] text-[var(--fg-muted)]">{tr('money.so.followers')}</p>
            <div className="flex flex-col">
              <Delta value={change(data.growth, p.platform, p.followers, 7)} label={tr('money.so.d7')} />
              <Delta value={change(data.growth, p.platform, p.followers, 30)} label={tr('money.so.d30')} />
            </div>
          </div>
          <div>
            <p className="font-display text-2xl font-bold tabular-nums">{compact(p.posts)}</p>
            <p className="text-[11px] text-[var(--fg-muted)]">{p.platform === 'tiktok' ? tr('money.so.videos') : tr('money.so.posts')}</p>
          </div>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button size="sm" onClick={onUpdate}>
            <SiteIcon name="pencil" size={13} /> {tr('money.so.updateNumbers')}
          </Button>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border)] px-3 text-xs font-medium hover:border-[var(--brand)]">
              <SiteIcon name="external" size={12} /> {tr('money.so.profile')}
            </a>
          ) : null}
        </div>
      </div>

      {/* One click to this account's messages, posts and stats */}
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {PLACES[p.platform].map((x) => (
            <li key={x.label}>
              <a
                href={x.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-full min-w-0 flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition hover:-translate-y-0.5 hover:border-[var(--brand)]"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: COLOR[p.platform] }}>
                  <SiteIcon name={x.icon} size={18} />
                </span>
                <span className="flex items-center gap-1.5 font-semibold">
                  {x.label} <SiteIcon name="external" size={12} className="text-[var(--fg-muted)]" />
                </span>
                <span className="text-xs text-[var(--fg-muted)]">{x.hint}</span>
              </a>
            </li>
          ))}
        </ul>

      <Panel title={tr('money.so.overTimeOf', { name: LABEL[p.platform] })}>
        <GrowthChart growth={growth} />
      </Panel>
      <TypedHistory rows={typed} />
    </div>
  )
}

/** Admin → Social media */
export function Social() {
  const tr = useAdminT()
  const [params, setParams] = useSearchParams()
  const [numbersOpen, setNumbersOpen] = useState(false)
  const overview = useQuery({
    queryKey: ['admin-social'],
    queryFn: async () => (await adminApi.social.overview()).data.data,
    staleTime: 5 * 60_000,
  })
  const data = overview.data
  const opened = data?.platforms.find((p) => p.platform === params.get('platform'))
  const profileOf = (platform: SocialPlatform) => SOCIAL_LINKS.find((s) => s.id === platform)?.href

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader
        title={tr('money.so.title')}
        description={tr('money.so.desc')}
        actions={
          <Button onClick={() => setNumbersOpen(true)}>
            <SiteIcon name="pencil" size={14} /> {tr('money.so.update')}
          </Button>
        }
      />

      {overview.isLoading ? (
        <div className="flex justify-center py-12"><Spinner size="lg" /></div>
      ) : overview.isError || !data ? (
        <QueryErrorState onRetry={() => overview.refetch()} />
      ) : opened ? (
        <PlatformPage p={opened} data={data} profileLink={profileOf(opened.platform)} onBack={() => setParams({})} onUpdate={() => setNumbersOpen(true)} />
      ) : (
        <>
          <Shortcuts />
          <div className="grid gap-3 md:grid-cols-3">
            {data.platforms.map((p) => (
              <AccountCard key={p.platform} p={p} growth={data.growth} profileLink={profileOf(p.platform)} onOpen={() => setParams({ platform: p.platform })} />
            ))}
          </div>
          <Panel title={tr('money.so.overTime')}>
            <GrowthChart growth={data.growth} />
          </Panel>
          <TypedHistory rows={data.typed} />
        </>
      )}

      {data ? <NumbersDialog open={numbersOpen} onClose={() => setNumbersOpen(false)} last={data.platforms} /> : null}
    </div>
  )
}
