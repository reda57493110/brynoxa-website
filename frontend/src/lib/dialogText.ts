/**
 * The Cancel / Confirm words of the confirm window in the admin language. The admin sets them when its
 * language is chosen (i18n/admin setCurrentAdminLang), so the shared window needs no admin texts in the shop.
 */
let adminWords: { cancel: string; confirm: string } | null = null
export function setAdminDialogText(words: { cancel: string; confirm: string } | null) {
  adminWords = words
}
export function adminDialogText() {
  return adminWords
}
