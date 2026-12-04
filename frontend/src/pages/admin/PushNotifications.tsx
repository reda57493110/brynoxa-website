import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { productsApi } from '@/api/productsApi'
import { getErrorMessage } from '@/api/client'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Spinner } from '@/components/ui/Spinner'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToastStore } from '@/store/toastStore'
import { useAdminT } from '@/store/adminLangStore'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Panel } from '@/components/admin/Panel'
import { StatCard } from '@/components/admin/customers/shared'
import { Switch } from '@/components/admin/settings/SettingsUi'
import { usePush } from '@/hooks/usePush'
import { formatDateTime } from '@/lib/format'
import type { PushOverview, PushSendPayload } from '@/types'
import { withBrand } from '@/lib/brand'

const TITLE_MAX = 80
const BODY_MAX = 240

type Lang = 'fr' | 'ar'
type Draft = { title: string; body: string }

const EMPTY_TRANSLATIONS: Record<Lang, Draft> = {
  fr: { title: '', body: '' },
  ar: { title: '', body: '' },
}

const PRODUCT_COPY = {
  main: { title: (name: string) => `New: ${name}`, body: 'Now available at Brynoxa. Tap to see price and details.' },
  fr: { title: (name: string) => `Nouveau : ${name}`, body: 'Disponible maintenant chez Brynoxa. Touchez pour voir le prix et les détails.' },
  ar: { title: (name: string) => `جديد: ${name}`, body: 'متوفر الآن لدى Brynoxa. اضغط لرؤية السعر والتفاصيل.' },
}

export function PushNotifications() {
  const tr = useAdminT()
  const qc = useQueryClient()
  const toast = useToastStore((s) => s.push)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [url, setUrl] = useState('')
  const [image, setImage] = useState('')
  const [productId, setProductId] = useState('')
  const [showLanguages, setShowLanguages] = useState(false)
  const [translations, setTranslations] = useState(EMPTY_TRANSLATIONS)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const overview = useQuery({
    queryKey: ['admin', 'push'],
    queryFn: async () => (await adminApi.push.overview()).data.data,
  })

  const products = useQuery({
    queryKey: ['admin', 'push', 'products'],
    queryFn: async () => (await productsApi.list({ limit: 50 })).data.data,
    staleTime: 60_000,
  })

  const payload = (): PushSendPayload => ({
    title: title.trim(),
    body: body.trim(),
    url: url.trim() || undefined,
    image: image.trim() || undefined,
    translations: showLanguages ? translations : undefined,
  })

  const resetForm = () => {
    setTitle('')
    setBody('')
    setUrl('')
    setImage('')
    setProductId('')
    setTranslations(EMPTY_TRANSLATIONS)
  }

  const send = useMutation({
    mutationFn: () => adminApi.push.send(payload()),
    onSuccess: (res) => {
      const result = res.data.data
      qc.invalidateQueries({ queryKey: ['admin', 'push'] })
      setConfirmOpen(false)
      resetForm()
      toast(tr('mkt.push.sent', { delivered: result.delivered, targeted: result.targeted }), 'success')
    },
    onError: (e) => {
      setConfirmOpen(false)
      toast(getErrorMessage(e), 'error')
    },
  })

  const test = useMutation({
    mutationFn: () => adminApi.push.test(payload()),
    onSuccess: (res) => {
      const result = res.data.data
      qc.invalidateQueries({ queryKey: ['admin', 'push'] })
      toast(
        tr(result.targeted === 1 ? 'mkt.push.testSent.one' : 'mkt.push.testSent.many', { delivered: result.delivered, targeted: result.targeted }),
        result.delivered ? 'success' : 'error'
      )
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const setTranslation = (lang: Lang, field: keyof Draft, value: string) =>
    setTranslations((prev) => ({ ...prev, [lang]: { ...prev[lang], [field]: value } }))

  const pickProduct = (id: string) => {
    setProductId(id)
    const product = products.data?.find((p) => p._id === id)
    if (!product) return
    const picture = product.images?.find((i) => i.isPrimary)?.url || product.images?.[0]?.url || ''
    setUrl(`/product/${product.slug}`)
    setImage(picture.startsWith('https://') ? picture : '')
    if (!title.trim()) setTitle(PRODUCT_COPY.main.title(product.name).slice(0, TITLE_MAX))
    if (!body.trim()) setBody(withBrand(PRODUCT_COPY.main.body))
    setTranslations((prev) => {
      const next = { ...prev }
      for (const lang of ['fr', 'ar'] as const) {
        next[lang] = {
          title: prev[lang].title || PRODUCT_COPY[lang].title(product.name).slice(0, TITLE_MAX),
          body: prev[lang].body || withBrand(PRODUCT_COPY[lang].body),
        }
      }
      return next
    })
  }

  if (overview.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" />
      </div>
    )
  }

  if (overview.isError) {
    return <QueryErrorState onRetry={() => overview.refetch()} />
  }

  const data = overview.data
  const subscribers = data?.subscribers ?? 0
  const hasDraft = title.trim().length >= 2 && body.trim().length >= 2
  const canSend = Boolean(data?.configured) && subscribers > 0 && hasDraft
  const canTest = Boolean(data?.configured) && (data?.myDevices ?? 0) > 0 && hasDraft

  const preview = (
    <div className="flex gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
      <img src="/brand/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title || tr('mkt.push.previewTitle')}</p>
        <p className="line-clamp-3 text-xs text-[var(--fg-muted)]">{body || tr('mkt.push.previewBody')}</p>
        {image ? <img src={image} alt="" className="mt-2 max-h-40 w-full rounded-lg object-cover" /> : null}
      </div>
    </div>
  )

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader title={tr('mkt.push.title')} description={tr('mkt.push.desc')} />

      {!data?.configured ? (
        <p className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3 text-sm">
          {tr('mkt.push.notConfigured')}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <StatCard label={tr('mkt.push.subscribers')} value={subscribers} />
        {(['fr', 'ar', 'en'] as const).map((locale) => (
          <StatCard key={locale} label={tr('mkt.push.speakers', { lang: locale.toUpperCase() })} value={data?.byLocale?.[locale] ?? 0} />
        ))}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <Panel
          title={tr('mkt.push.newTitle')}
          description={tr('mkt.push.newDesc')}
          footer={
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] bg-[var(--bg-muted)]/30 px-4 py-3 sm:px-5">
              <Button type="submit" form="push-form" disabled={!canSend} loading={send.isPending}>
                <SiteIcon name="send" size={14} />
                {tr(subscribers === 1 ? 'mkt.push.sendTo.one' : 'mkt.push.sendTo.many', { count: subscribers })}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!canTest}
                loading={test.isPending}
                onClick={() => test.mutate()}
                title={data?.myDevices ? undefined : tr('mkt.push.turnOnFirst')}
              >
                {tr('mkt.push.testMine')}
              </Button>
              {subscribers === 0 && data?.configured ? (
                <span className="text-xs text-[var(--fg-muted)]">{tr('mkt.push.noSubscribers')}</span>
              ) : null}
            </div>
          }
        >
          <form
            id="push-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (canSend) setConfirmOpen(true)
            }}
          >
            <Select
              label={tr('mkt.push.announce')}
              value={productId}
              onChange={(e) => pickProduct(e.target.value)}
              placeholder={products.isLoading ? tr('mkt.push.loadingProducts') : tr('mkt.push.chooseProduct')}
              options={(products.data ?? []).map((p) => ({ value: p._id, label: p.name }))}
            />
            <Input
              label={tr('mkt.push.titleLabel', { n: title.length, max: TITLE_MAX })}
              value={title}
              maxLength={TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr('mkt.push.titlePh')}
              required
            />
            <Textarea
              label={tr('mkt.push.messageLabel', { n: body.length, max: BODY_MAX })}
              value={body}
              maxLength={BODY_MAX}
              onChange={(e) => setBody(e.target.value)}
              placeholder={tr('mkt.push.messagePh')}
              className="min-h-24"
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={tr('mkt.push.link')} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={tr('mkt.push.linkPh')} />
              <Input label={tr('mkt.push.image')} value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…" />
            </div>

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <Switch
                checked={showLanguages}
                onChange={setShowLanguages}
                label={tr('mkt.push.langs')}
                hint={tr('mkt.push.langsHint')}
              />
              {showLanguages ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      { lang: 'fr', label: 'Français', dir: 'ltr' },
                      { lang: 'ar', label: 'العربية', dir: 'rtl' },
                    ] as const
                  ).map(({ lang, label, dir }) => (
                    <div key={lang} className="space-y-3" dir={dir}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--fg-muted)]">{label}</p>
                      <Input
                        aria-label={tr('mkt.push.langTitleAria', { lang: label })}
                        placeholder={tr('mkt.push.titlePlain')}
                        value={translations[lang].title}
                        maxLength={TITLE_MAX}
                        onChange={(e) => setTranslation(lang, 'title', e.target.value)}
                      />
                      <Textarea
                        aria-label={tr('mkt.push.langMessageAria', { lang: label })}
                        placeholder={tr('mkt.push.messagePlain')}
                        value={translations[lang].body}
                        maxLength={BODY_MAX}
                        onChange={(e) => setTranslation(lang, 'body', e.target.value)}
                        className="min-h-20"
                      />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </form>
        </Panel>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <Panel title={tr('mkt.push.preview')}>{preview}</Panel>
          {data?.configured ? <ThisDeviceCard data={data} /> : null}
        </div>
      </div>

      <Panel title={tr('mkt.push.history')} description={data?.campaigns?.length ? tr('mkt.push.lastSent', { count: data.campaigns.length }) : undefined}>
        {data?.campaigns?.length ? (
          <ul className="-my-2 divide-y divide-[var(--border)]">
            {data.campaigns.map((c) => {
              const clicks = c.clicks ?? 0
              const rate = c.delivered ? Math.round((clicks / c.delivered) * 100) : 0
              return (
                <li key={c._id} className="py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{c.title}</p>
                      <p className="line-clamp-1 text-xs text-[var(--fg-muted)]">{c.body}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={c.delivered > 0 ? 'success' : 'default'}>
                        {tr('mkt.push.delivered', { delivered: c.delivered, targeted: c.targeted })}
                      </Badge>
                      <Badge variant={clicks > 0 ? 'brand' : 'default'}>
                        {tr(clicks === 1 ? 'mkt.push.taps.one' : 'mkt.push.taps.many', { count: clicks })}
                        {c.delivered ? ` · ${rate}%` : ''}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--fg-muted)]">
                    {formatDateTime(c.createdAt)}
                    {c.sentByName ? ` · ${c.sentByName}` : ''}
                    {c.url ? ` · ${c.url}` : ''}
                    {c.translations?.fr || c.translations?.ar ? ' · FR/AR' : ''}
                    {c.removed ? tr('mkt.push.expiredRemoved', { count: c.removed }) : ''}
                  </p>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-[var(--fg-muted)]">{tr('mkt.push.noneSent')}</p>
        )}
      </Panel>

      <ConfirmDialog
        open={confirmOpen}
        title={tr('mkt.push.confirmTitle')}
        description={tr(subscribers === 1 ? 'mkt.push.confirmDesc.one' : 'mkt.push.confirmDesc.many', { count: subscribers })}
        confirmLabel={tr('mkt.push.sendNow')}
        loading={send.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => send.mutate()}
      />
    </div>
  )
}

/** Lets staff turn on push for the current browser so they get new-order alerts and test sends. */
function ThisDeviceCard({ data }: { data: PushOverview }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const { status, ready, busy, enable, disable } = usePush()

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'push'] })
  const linked = status === 'subscribed' && data.myDevices > 0

  let description: string
  if (!ready) description = tr('mkt.push.checking')
  else if (status === 'unsupported')
    description =
      tr('mkt.push.unsupported')
  else if (status === 'denied')
    description = tr('mkt.push.denied')
  else if (linked)
    description = tr(data.myDevices === 1 ? 'mkt.push.linked.one' : 'mkt.push.linked.many', { count: data.myDevices })
  else if (status === 'subscribed')
    description = tr('mkt.push.notLinked')
  else description = tr('mkt.push.turnOnHint')

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 sm:p-5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_15%,transparent)] text-[var(--brand-text)]">
          <SiteIcon name="bell" size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{tr('mkt.push.thisDevice')}</p>
          <p className="text-xs text-[var(--fg-muted)]">{description}</p>
        </div>
      </div>
      {ready && status !== 'unsupported' && status !== 'denied' ? (
        linked ? (
          <Button
            variant="ghost"
            size="sm"
            loading={busy}
            onClick={() => void disable().then(refresh)}
          >
            {tr('mkt.push.turnOffHere')}
          </Button>
        ) : (
          <Button size="sm" loading={busy} onClick={() => void enable().then(refresh)}>
            {status === 'subscribed' ? tr('mkt.push.link2') : tr('mkt.push.turnOnDevice')}
          </Button>
        )
      ) : null}
    </section>
  )
}
