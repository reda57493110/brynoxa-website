import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { m, useReducedMotion } from 'framer-motion'
import { Container } from '@/components/ui/Container'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Button } from '@/components/ui/Button'
import { ContactInfoCard } from '@/components/contact/ContactInfoCard'
import { SocialGlyph } from '@/components/contact/BrandIcons'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { contactApi } from '@/api/contactApi'
import { getErrorMessage } from '@/api/client'
import { PhoneText } from '@/components/ui/PhoneText'
import { CONTACT, SOCIAL_LINKS } from '@/lib/site'
import { useMessages, useT } from '@/hooks/useT'
import { useSeo } from '@/hooks/useSeo'
import { toast } from '@/store/toastStore'
import { useWhatsAppStore } from '@/store/whatsappStore'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/cn'
import { PageBand, bandPrimaryPill, pagePanel } from '@/components/layout/PageBand'
import { HomeSectionHead } from '@/components/home/HomeShelf'

const CONTACT_HERO_IMAGE =
  'https://images.unsplash.com/photo-1525182008055-f88b95ff7980?auto=format&fit=crop&w=2560&q=80'

type FormErrors = Partial<Record<'name' | 'email' | 'subject' | 'message' | 'company', string>>

/**
 * "Send a message" topics: each one says what to write, shows an example, asks for the order
 * number when it helps, and links to the page that may answer at once (tracking, returns, warranty).
 */
const CONTACT_TOPICS = ['order', 'warranty', 'return', 'advice', 'bulk', 'other'] as const
type ContactTopic = (typeof CONTACT_TOPICS)[number]
const TOPIC_TEXT = {
  order: { label: 'contact.subjectOrder', hint: 'contact.hintOrder', ph: 'contact.phOrder' },
  warranty: { label: 'contact.subjectWarranty', hint: 'contact.hintWarranty', ph: 'contact.phWarranty' },
  return: { label: 'contact.subjectReturn', hint: 'contact.hintReturn', ph: 'contact.phReturn' },
  advice: { label: 'contact.subjectAdvice', hint: 'contact.hintAdvice', ph: 'contact.phAdvice' },
  bulk: { label: 'contact.subjectBulk', hint: 'contact.hintBulk', ph: 'contact.phBulk' },
  other: { label: 'contact.subjectOther', hint: 'contact.hintOther', ph: 'contact.phOther' },
} as const
/** Topics where the order number helps us find the order at once */
const ORDER_TOPICS: ContactTopic[] = ['order', 'warranty', 'return']
const MESSAGE_MAX = 5000

export function Contact() {
  const reduceMotion = useReducedMotion()
  const { contact } = useMessages()
  const t = useT()
  const openWhatsAppPicker = useWhatsAppStore((s) => s.open)
  const user = useAuthStore((s) => s.user)
  // /contact?topic=order&order=BRX-… (from an order page) opens the form ready
  const [params] = useSearchParams()
  const startTopic = CONTACT_TOPICS.find((x) => x === params.get('topic')) ?? ''
  const startOrder = (params.get('order') || '').slice(0, 40)

  const [topic, setTopic] = useState<ContactTopic | ''>(startTopic || (startOrder ? 'order' : ''))
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email && !/\.invalid$/i.test(user.email) ? user.email : '')
  const [subject, setSubject] = useState(startTopic || startOrder ? t(TOPIC_TEXT[startTopic || 'order'].label) : '')
  const [message, setMessage] = useState('')
  const [orderNumber, setOrderNumber] = useState(startOrder)
  const [phone, setPhone] = useState(user?.phone ?? '')
  const pickTopic = (next: ContactTopic) => {
    // The subject follows the topic, unless the customer wrote their own
    const auto = !subject.trim() || CONTACT_TOPICS.some((x) => t(TOPIC_TEXT[x].label) === subject)
    setTopic(next)
    if (auto) setSubject(t(TOPIC_TEXT[next].label))
  }
  const askOrder = (topic && ORDER_TOPICS.includes(topic)) || Boolean(orderNumber)
  // Writing as a business = the "Bulk / business" topic, with the company's details
  const business = topic === 'bulk'
  const [company, setCompany] = useState('')
  const [ice, setIce] = useState('')
  const [quantity, setQuantity] = useState('')
  const [city, setCity] = useState('')
  const [invoice, setInvoice] = useState(false)
  const writeAs = (asBusiness: boolean) => {
    if (asBusiness) pickTopic('bulk')
    else if (business) {
      setTopic('')
      if (subject === t(TOPIC_TEXT.bulk.label)) setSubject('')
    }
  }
  const [errors, setErrors] = useState<FormErrors>({})
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState('')

  const [newsEmail, setNewsEmail] = useState('')
  const [newsError, setNewsError] = useState('')
  const [newsLoading, setNewsLoading] = useState(false)
  const [newsDone, setNewsDone] = useState(false)

  useSeo({
    title: t('meta.contactTitle'),
    description: t('meta.contactDescription'),
    path: '/contact',
  })

  const validate = (): boolean => {
    const next: FormErrors = {}
    if (name.trim().length < 2) next.name = t('contact.errName')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t('contact.errEmail')
    if (business && company.trim().length < 2) next.company = t('contact.errCompany')
    else if (!business && subject.trim().length < 3) next.subject = t('contact.errSubject')
    if (message.trim().length < 10) next.message = t('contact.errMessage')
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')
    setSent(false)
    if (!validate()) return

    setSending(true)
    try {
      await contactApi.sendMessage({
        name: name.trim(),
        email: email.trim(),
        subject: business ? `${t('contact.bizTitle')} — ${company.trim()}`.slice(0, 120) : subject.trim(),
        message: message.trim(),
        ...(business
          ? {
              business: {
                company: company.trim(),
                ...(ice.trim() ? { ice: ice.trim() } : {}),
                ...(quantity.trim() ? { quantity: quantity.trim() } : {}),
                ...(city.trim() ? { city: city.trim() } : {}),
                ...(invoice ? { invoice: true } : {}),
              },
            }
          : {}),
        ...(!business && orderNumber.trim() ? { orderNumber: orderNumber.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      })
      setSent(true)
      setSubject('')
      setMessage('')
      setOrderNumber('')
      setTopic('')
      setErrors({})
      toast.success(t('contact.sentToast'))
    } catch (err) {
      const msg = getErrorMessage(err, t('contact.sendFail'))
      setFormError(msg)
      toast.error(msg)
    } finally {
      setSending(false)
    }
  }

  const onNewsletter = async (e: FormEvent) => {
    e.preventDefault()
    setNewsError('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newsEmail.trim())) {
      setNewsError(t('contact.errNewsEmail'))
      return
    }
    setNewsLoading(true)
    try {
      await contactApi.subscribe(newsEmail.trim())
      setNewsDone(true)
      setNewsEmail('')
      toast.success(t('contact.subscribeToast'))
    } catch (err) {
      const msg = getErrorMessage(err, t('contact.subscribeFail'))
      setNewsError(msg)
      toast.error(msg)
    } finally {
      setNewsLoading(false)
    }
  }

  return (
    <>
      <div className="pt-2 sm:pt-4">
        <PageBand
          crumbs={[{ label: t('common.contact') }]}
          titleId="contact-hero-title"
          image={CONTACT_HERO_IMAGE}
          imagePosition="object-[50%_45%]"
          kicker={t('contact.heroKicker')}
          title={t('contact.heroTitle')}
          accent={t('contact.heroTitleAccent')}
          body={t('contact.heroBody')}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button type="button" onClick={() => openWhatsAppPicker()} className={bandPrimaryPill}>
              <SiteIcon name="chat" size={17} />
              {t('contact.whatsapp')}
            </button>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-white/85 sm:text-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand)] opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--brand)]" />
              </span>
              {contact.heroSupportChip}
            </span>
          </div>
        </PageBand>
      </div>

      <section
        id="message"
        aria-labelledby="contact-form-heading"
        className="scroll-mt-[calc(var(--nav-height)+1rem)] pt-3 sm:pt-5"
      >
        <Container>
          <div className="grid items-start gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className={pagePanel}>
              <HomeSectionHead id="contact-form-heading" title={t('contact.sendMessage')} body={t('contact.formBody')} />

              <div>
                {sent ? (
                  <m.div
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-start gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--success)_35%,var(--border))] bg-[color-mix(in_srgb,var(--success)_10%,var(--bg-elevated))] p-4 sm:p-5"
                    role="status"
                  >
                    <SiteIcon name="check" size={18} className="mt-0.5 shrink-0 text-[var(--success)]" />
                    <div>
                      <p className="font-semibold">{t('contact.received')}</p>
                      <p className="mt-1 text-sm text-[var(--fg-muted)]">{t('contact.receivedBody')}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4 rounded-full"
                        onClick={() => setSent(false)}
                      >
                        {t('contact.sendAnother')}
                      </Button>
                    </div>
                  </m.div>
                ) : (
                  <form
                    className="space-y-3.5 sm:space-y-4"
                    onSubmit={onSubmit}
                    noValidate
                  >
                    {/* Customer or business: a business gets its own request form */}
                    <div role="radiogroup" aria-label={t('contact.whoLabel')} className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1">
                      {([false, true] as const).map((asBusiness) => (
                        <button
                          key={String(asBusiness)}
                          type="button"
                          role="radio"
                          aria-checked={business === asBusiness}
                          onClick={() => writeAs(asBusiness)}
                          className={cn(
                            'flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]',
                            business === asBusiness
                              ? 'bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-text)]'
                              : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                          )}
                        >
                          <SiteIcon name={asBusiness ? 'warehouse' : 'user'} size={16} />
                          {t(asBusiness ? 'contact.whoBusiness' : 'contact.whoPersonal')}
                        </button>
                      ))}
                    </div>

                    {business ? (
                      <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand)_35%,var(--border))] bg-[color-mix(in_srgb,var(--brand)_6%,var(--bg-elevated))] p-4">
                        <p className="flex items-center gap-2 text-base font-bold">
                          <SiteIcon name="warehouse" size={18} className="text-[var(--brand-text)]" />
                          {t('contact.bizTitle')}
                        </p>
                        <p className="mt-1 text-[13px] leading-relaxed text-[var(--fg-muted)]">{t('contact.bizBody')}</p>
                        <ul className="mt-3 grid gap-1.5 text-[13px] sm:grid-cols-3">
                          {(['contact.bizPerk1', 'contact.bizPerk2', 'contact.bizPerk3'] as const).map((k) => (
                            <li key={k} className="flex items-center gap-1.5">
                              <SiteIcon name="check" size={14} className="shrink-0 text-[var(--success)]" />
                              {t(k)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {business ? (
                      <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4">
                        <Input
                          label={t('contact.company')}
                          name="company"
                          autoComplete="organization"
                          maxLength={120}
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          error={errors.company}
                          required
                          aria-invalid={Boolean(errors.company)}
                        />
                        <Input label={t('contact.ice')} name="ice" dir="ltr" inputMode="numeric" maxLength={20} value={ice} onChange={(e) => setIce(e.target.value)} />
                        <Input
                          label={t('contact.quantity')}
                          name="quantity"
                          placeholder={t('contact.quantityPh')}
                          maxLength={80}
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                        />
                        <Input label={t('contact.city')} name="city" autoComplete="address-level2" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />
                        <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
                          <input type="checkbox" checked={invoice} onChange={(e) => setInvoice(e.target.checked)} className="size-4 accent-[var(--brand)]" />
                          {t('contact.invoice')}
                        </label>
                      </div>
                    ) : (
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium">{t('contact.topicLabel')}</legend>
                      <div className="flex flex-wrap gap-2">
                        {CONTACT_TOPICS.filter((id) => id !== 'bulk').map((id) => (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={topic === id}
                            onClick={() => pickTopic(id)}
                            className={cn(
                              'h-8 rounded-full border px-3 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]',
                              topic === id
                                ? 'border-transparent bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-text)]'
                                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--brand)] hover:text-[var(--brand-text)]'
                            )}
                          >
                            {t(TOPIC_TEXT[id].label)}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    )}

                    {topic && !business ? (
                      <div className="flex items-start gap-2.5 rounded-xl bg-[color-mix(in_srgb,var(--brand)_8%,transparent)] px-3 py-2.5" aria-live="polite">
                        <SiteIcon name="help" size={16} className="mt-0.5 shrink-0 text-[var(--brand-text)]" />
                        <div className="min-w-0 text-[13px] leading-relaxed">
                          <p>{t(TOPIC_TEXT[topic].hint)}</p>
                          {topic === 'order' ? (
                            <Link to="/track-order" className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-text)] hover:underline">
                              <SiteIcon name="truck" size={14} /> {t('contact.quickTrack')}
                            </Link>
                          ) : topic === 'return' ? (
                            <Link to="/services/returns" className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-text)] hover:underline">
                              <SiteIcon name="refresh" size={14} /> {t('contact.quickReturn')}
                            </Link>
                          ) : topic === 'warranty' ? (
                            <Link to="/services/warranty" className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-text)] hover:underline">
                              <SiteIcon name="shield" size={14} /> {t('contact.quickWarranty')}
                            </Link>
                          ) : topic === 'advice' ? (
                            <button type="button" onClick={() => openWhatsAppPicker()} className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-text)] hover:underline">
                              <SiteIcon name="chat" size={14} /> {t('contact.quickAdvice')}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4">
                      <Input
                        label={t(business ? 'contact.bizName' : 'contact.fullName')}
                        name="name"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        error={errors.name}
                        required
                        aria-invalid={Boolean(errors.name)}
                      />
                      <Input
                        label={t(business ? 'contact.bizEmail' : 'contact.email')}
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        error={errors.email}
                        required
                        aria-invalid={Boolean(errors.email)}
                      />
                    </div>
                    <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4">
                      {askOrder && !business ? (
                        <div>
                          <Input
                            label={t('contact.orderNumber')}
                            name="orderNumber"
                            dir="ltr"
                            placeholder="BRX-…"
                            maxLength={40}
                            value={orderNumber}
                            onChange={(e) => setOrderNumber(e.target.value)}
                          />
                          <p className="mt-1 text-[11px] text-[var(--fg-muted)]">{t('contact.orderNumberHint')}</p>
                        </div>
                      ) : null}
                      <div>
                        <Input
                          label={t('contact.phoneOptional')}
                          name="phone"
                          type="tel"
                          dir="ltr"
                          autoComplete="tel"
                          inputMode="tel"
                          placeholder="06 12 34 56 78"
                          maxLength={30}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                        <p className="mt-1 text-[11px] text-[var(--fg-muted)]">{t('contact.phoneHint')}</p>
                      </div>
                    </div>
                    {business ? null : (
                      <Input
                        label={t('contact.subject')}
                        name="subject"
                        maxLength={120}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        error={errors.subject}
                        required
                        aria-invalid={Boolean(errors.subject)}
                      />
                    )}
                    <div>
                      <Textarea
                        label={t('contact.message')}
                        name="message"
                        rows={5}
                        maxLength={MESSAGE_MAX}
                        placeholder={t(TOPIC_TEXT[topic || 'other'].ph)}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        error={errors.message}
                        required
                        aria-invalid={Boolean(errors.message)}
                      />
                      {message.length > MESSAGE_MAX * 0.8 ? (
                        <p className="mt-1 text-end text-[11px] tabular-nums text-[var(--fg-muted)]">
                          {message.length} / {MESSAGE_MAX}
                        </p>
                      ) : null}
                    </div>
                    {formError ? (
                      <p className="text-sm text-[var(--danger)]" role="alert">
                        {formError}
                      </p>
                    ) : null}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                      <Button type="submit" size="lg" loading={sending} className="w-full rounded-full sm:w-auto">
                        <SiteIcon name="send" size={16} />
                        {t(business ? 'contact.bizSend' : 'contact.send')}
                      </Button>
                      <div className="text-xs leading-relaxed text-[var(--fg-muted)]">
                        <p className="flex items-center gap-1.5">
                          <SiteIcon name="clock" size={13} /> {t('contact.replyEmail')}
                        </p>
                        <button type="button" onClick={() => openWhatsAppPicker()} className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-[var(--brand-text)] hover:underline">
                          <SiteIcon name="chat" size={13} /> {t('contact.replyFaster')}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <aside className={cn(pagePanel, 'space-y-3 sm:space-y-4 lg:sticky lg:top-24')} aria-labelledby="contact-info-heading">
              <div>
                <HomeSectionHead id="contact-info-heading" title={t('contact.channelsTitle')} className="mb-1 sm:mb-2" />
                <p className="text-[13px] leading-relaxed text-[var(--fg-muted)] sm:text-sm">{t('contact.noShop')}</p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                <ContactInfoCard
                  icon={<SiteIcon name="chat" size={18} />}
                  label={t('contact.whatsapp')}
                  value={<PhoneText>{CONTACT.whatsapp.value}</PhoneText>}
                  onClick={() => openWhatsAppPicker()}
                />
                <ContactInfoCard
                  icon={<SiteIcon name="phone" size={18} />}
                  label={t('contact.phone')}
                  value={<PhoneText>{CONTACT.phone.value}</PhoneText>}
                  href={CONTACT.phone.href}
                />
                <ContactInfoCard
                  icon={<SiteIcon name="mail" size={18} />}
                  label={t('contact.email')}
                  value={CONTACT.email.value}
                  href={CONTACT.email.href}
                />
                <ContactInfoCard
                  icon={<SiteIcon name="clock" size={18} />}
                  label={t('contact.hours')}
                  value={t('contact.hoursValue')}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                <p className="text-sm font-semibold text-[var(--fg)]">{t('contact.social')}</p>
                <div className="flex flex-wrap gap-2">
                  {SOCIAL_LINKS.map((s) =>
                    s.id === 'whatsapp' ? (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => openWhatsAppPicker()}
                        aria-label={t('nav.socialOpens', { name: s.name })}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] transition hover:border-[var(--brand)] hover:text-[var(--brand-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
                      >
                        <SocialGlyph id={s.id} size={16} />
                      </button>
                    ) : (
                      <a
                        key={s.id}
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('nav.socialOpens', { name: s.name })}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] transition hover:border-[var(--brand)] hover:text-[var(--brand-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
                      >
                        <SocialGlyph id={s.id} size={16} />
                      </a>
                    )
                  )}
                </div>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      {/* Common questions live in the Help Center (no second FAQ here) */}
      <section aria-label={t('help.kicker')} className="pt-3 sm:pt-5">
        <Container>
          <Link
            to="/help"
            className="group flex items-center justify-between gap-3 rounded-[1.25rem] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3.5 text-sm font-bold transition hover:border-[var(--brand)] hover:text-[var(--brand-text)] sm:rounded-2xl sm:px-6 sm:py-4"
          >
            <span className="inline-flex items-center gap-2.5">
              <SiteIcon name="help" size={17} className="text-[var(--brand-text)]" />
              {t('contact.helpLine')}
            </span>
            <SiteIcon name="arrow-right" size={16} className="shrink-0 transition group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
          </Link>
        </Container>
      </section>

      <section aria-labelledby="newsletter-heading" className="pb-8 pt-3 sm:pb-12 sm:pt-5">
        <Container>
          <m.div
            className="relative overflow-hidden rounded-[1.25rem] border border-[rgb(0_194_255/0.3)] bg-[linear-gradient(110deg,rgb(0_194_255/0.16),rgb(0_194_255/0.04)_55%,transparent)] px-4 py-5 sm:rounded-[2rem] sm:px-8 sm:py-8 lg:px-10"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="relative grid items-center gap-5 lg:grid-cols-[minmax(0,1fr)_min(26rem,100%)] lg:gap-10">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--brand-text)] sm:text-xs">{t('contact.newsletter')}</p>
                <h2
                  id="newsletter-heading"
                  className="mt-1 font-display text-[15px] font-extrabold uppercase leading-tight tracking-tight sm:mt-1.5 sm:text-2xl"
                >
                  {t('contact.newsTitle')}
                </h2>
                <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[var(--fg-muted)] sm:text-base">
                  {t('contact.newsBody')}
                </p>
              </div>
              <div>
                {newsDone ? (
                  <p className="text-sm font-medium text-[var(--brand-text)]" role="status">
                    {t('contact.subscribed')}
                  </p>
                ) : (
                  <form
                    onSubmit={onNewsletter}
                    className="flex flex-col gap-3 sm:flex-row sm:items-start"
                    noValidate
                  >
                    <div className="flex-1 text-start">
                      <label htmlFor="newsletter-email" className="sr-only">
                        {t('contact.newsEmail')}
                      </label>
                      <input
                        id="newsletter-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@email.com"
                        value={newsEmail}
                        onChange={(e) => setNewsEmail(e.target.value)}
                        aria-invalid={Boolean(newsError)}
                        className={cn(
                          'h-12 w-full rounded-full border border-[var(--border)] bg-[var(--bg-input)] px-5 text-[var(--fg)] placeholder:text-[var(--fg-muted)] outline-none transition ring-brand',
                          newsError && 'border-[var(--danger)]'
                        )}
                      />
                      {newsError ? (
                        <p className="mt-1.5 px-2 text-xs text-[var(--danger)]" role="alert">
                          {newsError}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="submit"
                      size="lg"
                      loading={newsLoading}
                      className="w-full rounded-full sm:w-auto sm:min-w-[8.5rem]"
                    >
                      {t('contact.subscribe')}
                    </Button>
                  </form>
                )}
              </div>
            </div>
          </m.div>
        </Container>
      </section>
    </>
  )
}
