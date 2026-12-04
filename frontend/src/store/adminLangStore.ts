import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { adminText, setCurrentAdminLang, type AdminKey, type AdminLang } from '@/i18n/admin'
import { getMessages, loadLocale } from '@/i18n'

interface AdminLangState {
  lang: AdminLang
  /** The shop dictionary loaded for that language (product kinds… shared with the shop) */
  shopReady: AdminLang
  setLang: (lang: AdminLang) => void
}

/** The language of the admin (separate from the shop's: staff choose their own, kept on this device) */
export const useAdminLangStore = create<AdminLangState>()(
  persist(
    (set) => ({
      lang: 'en',
      shopReady: 'en',
      setLang: (lang) => set({ lang }),
    }),
    { name: 'brynoxa-admin-lang', partialize: (s) => ({ lang: s.lang }) }
  )
)

// Plain functions (status labels…) read the language from i18n/admin: keep it in step
setCurrentAdminLang(useAdminLangStore.getState().lang)
useAdminLangStore.subscribe((s) => setCurrentAdminLang(s.lang))

// Texts the admin shares with the shop (accessory kinds…): load the shop dictionary of the admin
// language once, then the few components using it redraw (useAdminShopTexts) — no page reload
function loadShopTexts(lang: AdminLang) {
  if (lang === useAdminLangStore.getState().shopReady) return
  void loadLocale(lang).then(() => {
    if (useAdminLangStore.getState().lang === lang) useAdminLangStore.setState({ shopReady: lang })
  })
}
loadShopTexts(useAdminLangStore.getState().lang)
useAdminLangStore.subscribe((s) => loadShopTexts(s.lang))

/** The shop's texts in the admin language (English until loaded); the component redraws when ready */
export function useAdminShopTexts() {
  return getMessages(useAdminLangStore((s) => s.shopReady))
}
/** Same, for plain functions called while rendering a component that uses useAdminShopTexts() */
export function adminShopTexts() {
  return getMessages(useAdminLangStore.getState().shopReady)
}

/** Admin texts in the chosen language: const a = useAdminT(); a('nav.orders') */
export function useAdminT() {
  const lang = useAdminLangStore((s) => s.lang)
  return (key: AdminKey, vars?: Record<string, string | number>) => adminText(lang, key, vars)
}
