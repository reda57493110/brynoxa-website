// Fixes from the December 2026 site check: dates in the reader's language, "today" in Morocco
// time, account / password / verify pages, Buy now quantity, Setups error, all orders reachable;
// admin: unsaved changes guarded on menu links, bulk cancel warns about deposits, Social asks
// before deleting, Arabic table headings and timeline.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { formatDate, formatDateTime, setDateLanguage } from '../frontend/src/lib/format.ts'
import { moroccoDay } from '../frontend/src/lib/moroccoDay.ts'

const root = path.resolve(import.meta.dirname, '..')
const src = (p: string) => fs.readFileSync(path.join(root, 'frontend/src', p), 'utf8')

test('dates follow the language (Moroccan French / Arabic, Latin digits)', () => {
  const d = '2026-12-04T15:30:00Z'
  setDateLanguage('en')
  assert.match(formatDate(d), /Dec 4, 2026/)
  setDateLanguage('fr')
  assert.match(formatDate(d), /4 déc\. 2026/)
  setDateLanguage('ar')
  assert.match(formatDate(d), /4 دجنبر 2026/)
  assert.doesNotMatch(formatDateTime(d), /[٠-٩]/, 'Latin digits')
  setDateLanguage(null)
  assert.ok(src('i18n/admin.ts').includes('setDateLanguage(lang)'), 'admin dates follow the admin language')
})

test('"today" is the Moroccan day, also just after midnight', () => {
  // 23:30 UTC on Dec 4 is 00:30 on Dec 5 in Morocco (UTC+1)
  assert.equal(moroccoDay(0, new Date('2026-12-04T23:30:00Z')), '2026-12-05')
  assert.equal(moroccoDay(-30, new Date('2026-12-04T12:00:00Z')), '2026-11-04')
  assert.ok(src('components/admin/ads/adsHelpers.ts').includes('export const today = () => moroccoDay()'), 'Ads "today" is the Moroccan day')
  for (const f of ['pages/admin/Ads.tsx', 'components/admin/ads/adsHelpers.ts', 'components/admin/ads/CampaignForm.tsx', 'components/admin/ads/SpendForm.tsx', 'pages/admin/Social.tsx']) assert.doesNotMatch(src(f), /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, f)
})

test('shop: account, password, verify, Buy now, Setups, My orders', () => {
  const acc = src('pages/store/AccountSettings.tsx')
  assert.ok(acc.includes('isDefault: makeDefault || !hasAddresses'), 'a new address is the main one only if asked (or the first)')
  assert.ok(acc.includes('loading={removeAddress.isPending && removeAddress.variables === a._id}'))
  const reset = src('pages/store/ResetPassword.tsx')
  assert.ok(reset.includes("setError(t('auth.passwordTooShort'))") && reset.includes("t('auth.linkInvalid')") && reset.includes('to="/forgot-password"'))
  const verify = src('pages/store/VerifyEmail.tsx')
  assert.doesNotMatch(verify, /<Button/, 'no button inside a link')
  assert.ok(verify.includes("t('auth.checkingLink')") && verify.includes("setError(t('auth.linkInvalid'))"))
  assert.ok(src('pages/store/ProductDetail.tsx').includes('cart.updateQty(p._id, qty)'), 'Buy now keeps the chosen quantity')
  assert.ok(src('pages/store/Setups.tsx').includes('<QueryErrorState onRetry={current.retry} />'))
  assert.ok(src('hooks/useSetupLists.ts').includes('enabled: !first || id === first || !firstList.isPending'), 'the setup on screen first')
  const orders = src('pages/store/Orders.tsx')
  assert.ok(orders.includes('ordersApi.list({ page, limit: 20 })') && orders.includes('<Pagination'), 'every order can be reached')
  for (const l of ['en', 'fr', 'ar']) {
    const t = src(`i18n/${l}.ts`)
    for (const k of ['linkInvalid', 'newResetLink', 'checkingLink', 'makeDefault']) assert.ok(t.includes(`    ${k}: '`), `${l}: ${k}`)
  }
})

test('admin: unsaved changes, bulk cancel deposits, Social confirm, Arabic layout', () => {
  for (const f of ['pages/admin/ProductForm.tsx', 'pages/admin/CompleteSetupAdmin.tsx', 'pages/admin/Settings.tsx']) {
    const s = src(f)
    assert.ok(s.includes('useUnsavedGuard('), f)
    assert.ok(!s.includes("addEventListener('beforeunload'"), `${f}: one shared guard`)
  }
  const guard = src('hooks/useUnsavedGuard.ts')
  assert.ok(guard.includes("document.addEventListener('click', onClick, true)") && guard.includes("at('common.leaveUnsaved')"))
  assert.ok(src('pages/admin/Orders.tsx').includes("bulk.status === 'cancelled' && depositPaid(bulk) ? tr('orders.bulkDepositWarn'"))
  const social = src('pages/admin/Social.tsx')
  assert.ok(social.includes('onClick={() => setConfirm(r)}') && social.includes('<ConfirmDialog'), 'asks before deleting a day')
  const adminFiles = ['pages/admin', 'components/admin'].flatMap((d) => fs.readdirSync(path.join(root, 'frontend/src', d), { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`))
  for (const f of adminFiles) assert.doesNotMatch(src(f), /\btext-left\b/, `${f}: text-start (Arabic)`)
  assert.ok(src('pages/admin/InventoryRepair.tsx').includes('border-s border-[var(--border)] ps-4'))
})
