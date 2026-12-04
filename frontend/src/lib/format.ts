export function formatCurrency(amount: number) {
  const formatted = new Intl.NumberFormat('en', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
  // LTR mark keeps "1,200 DH" readable inside RTL pages
  return `\u200E${formatted} DH`
}

/**
 * Dates in the reader's language: the shop's language (the <html lang> set by applyLocale), or in
 * the admin the admin language (setDateLanguage, called by i18n/admin). Moroccan forms: '4 déc. 2026',
 * '4 دجنبر 2026' (Latin digits).
 */
const DATE_LOCALE: Record<string, string> = { en: 'en-US', fr: 'fr-MA', ar: 'ar-MA' }
let dateLanguage: string | null = null
export function setDateLanguage(lang: string | null) {
  dateLanguage = lang
}
export function dateLocale() {
  const lang = dateLanguage ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en')
  return DATE_LOCALE[lang] ?? 'en-US'
}

export function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat(dateLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value))
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat(dateLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

/** Whole dirhams for summary figures (KPIs, averages): "1,375 DH" rather than "1,375.41 DH". */
export function formatCurrencyRounded(amount: number) {
  return formatCurrency(Math.round(amount))
}
