import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { Textarea } from '@/components/ui/Textarea'
import { useToastStore } from '@/store/toastStore'
import type { EmailEvent, EmailMessageEvent, StoreSettings } from '@/types'
import { SaveBar, SettingsCard, Switch } from './settings/SettingsUi'
import { useReportDirty } from './settings/dirty'
import type { AdminKey } from '@/i18n/admin'
import { useAdminT } from '@/store/adminLangStore'

const EMAILS: { key: EmailEvent; label: AdminKey; when: AdminKey; customer: boolean }[] = [
  { key: 'orderPlaced', label: 'set.em.orderPlaced', when: 'set.em.orderPlaced.when', customer: true },
  { key: 'orderConfirmed', label: 'set.em.orderConfirmed', when: 'set.em.orderConfirmed.when', customer: true },
  { key: 'orderShipped', label: 'set.em.orderShipped', when: 'set.em.orderShipped.when', customer: true },
  { key: 'orderDelivered', label: 'set.em.orderDelivered', when: 'set.em.orderDelivered.when', customer: true },
  { key: 'orderCancelled', label: 'set.em.orderCancelled', when: 'set.em.orderCancelled.when', customer: true },
  { key: 'depositRequested', label: 'set.em.depositRequested', when: 'set.em.depositRequested.when', customer: true },
  { key: 'depositReceived', label: 'set.em.depositReceived', when: 'set.em.depositReceived.when', customer: true },
  { key: 'staffNewOrder', label: 'set.em.staffNewOrder', when: 'set.em.staffNewOrder.when', customer: false },
  { key: 'securityAlerts', label: 'set.em.securityAlerts', when: 'set.em.securityAlerts.when', customer: false },
]

const isMessageEvent = (key: EmailEvent): key is EmailMessageEvent =>
  key !== 'staffNewOrder' && key !== 'securityAlerts'

/** Admin: switch automatic emails on/off, add a custom message, and send yourself a test. */
export function EmailNotificationsSettings({ settings }: { settings?: StoreSettings }) {
  const tr = useAdminT()
  const qc = useQueryClient()
  const toast = useToastStore((s) => s.push)
  const [enabled, setEnabled] = useState<Partial<Record<EmailEvent, boolean>>>({})
  const [messages, setMessages] = useState<Partial<Record<EmailMessageEvent, string>>>({})
  const [open, setOpen] = useState<EmailMessageEvent | null>(null)

  const reset = useCallback(() => {
    if (!settings) return
    setEnabled(settings.emailNotifications ?? {})
    setMessages(settings.emailMessages ?? {})
  }, [settings])
  useEffect(reset, [reset])

  const save = useMutation({
    mutationFn: () =>
      adminApi.settings.update({
        emailNotifications: Object.fromEntries(EMAILS.map(({ key }) => [key, enabled[key] !== false])),
        emailMessages: messages,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
      toast(tr('set.em.saved'), 'success')
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const test = useMutation({
    mutationFn: (type: EmailMessageEvent) => adminApi.emailTest(type),
    onSuccess: (res) => toast(tr('set.em.testSent', { to: res.data.data.sentTo }), 'success'),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const savedEnabled = (key: EmailEvent) => settings?.emailNotifications?.[key] !== false

  const dirty =
    Boolean(settings) &&
    (EMAILS.some(({ key }) => (enabled[key] !== false) !== savedEnabled(key)) ||
      EMAILS.some(({ key }) => isMessageEvent(key) && (messages[key] ?? '').trim() !== (settings?.emailMessages?.[key] ?? '').trim()))
  useReportDirty('emails', dirty)

  const group = (customer: boolean) => (
    <ul className="divide-y divide-[var(--border)]">
      {EMAILS.filter((e) => e.customer === customer).map(({ key, label, when }) => {
        const messageKey = isMessageEvent(key) ? key : null
        return (
          <li key={key} className="py-3 first:pt-0 last:pb-0">
            <Switch checked={enabled[key] !== false} onChange={(v) => setEnabled({ ...enabled, [key]: v })} label={tr(label)} hint={tr(when)} />
            {messageKey ? (
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setOpen(open === messageKey ? null : messageKey)}
                  className="font-medium text-[var(--brand-text)] hover:underline"
                >
                  {messages[messageKey]?.trim() ? tr('set.em.editMsg') : tr('set.em.addMsg')}
                </button>
                <button
                  type="button"
                  disabled={!savedEnabled(key) || test.isPending}
                  title={savedEnabled(key) ? tr('set.em.testHint') : tr('set.em.turnOn')}
                  onClick={() => test.mutate(messageKey)}
                  className="font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-40"
                >
                  {test.isPending && test.variables === messageKey ? tr('set.em.sending') : tr('set.em.sendTest')}
                </button>
              </div>
            ) : null}
            {messageKey && open === messageKey ? (
              <div className="mt-2">
                <Textarea
                  aria-label={tr('set.em.msgFor', { name: tr(label) })}
                  value={messages[messageKey] ?? ''}
                  onChange={(e) => setMessages({ ...messages, [messageKey]: e.target.value })}
                  rows={3}
                  maxLength={1000}
                  placeholder={tr('set.em.msgPh')}
                />
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )

  return (
    <SettingsCard
      title={tr('set.em.title')}
      description={tr('set.em.desc')}
      footer={<SaveBar dirty={dirty} saving={save.isPending} onReset={reset} onSave={() => save.mutate()} />}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--fg-muted)]">{tr('set.em.toCustomers')}</p>
      {group(true)}
      <p className="border-t border-[var(--border)] pt-4 text-xs font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
        {tr('set.em.toStore')}
      </p>
      {group(false)}
    </SettingsCard>
  )
}
