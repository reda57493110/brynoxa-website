// Fixes after the Dec 2026 page review: sign-up returns to where the visitor came from, Compare keeps the saved
// products when refreshing fails, the order page searches once typing pauses, a bad ?page= shows page 1,
// lighter band photos, the site's own confirm window everywhere (Cancel / Confirm in the reader's language),
// and shop order pages no longer download every admin text.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const src = (p: string) => fs.readFileSync(path.join(root, 'frontend/src', p), 'utf8')

test('sign-up goes back to the page that sent the visitor (never to sign-in pages or the admin)', () => {
  const reg = src('pages/store/Register.tsx')
  assert.ok(reg.includes("!/^\\/(login|register|admin)/.test(fromState) ? fromState : '/'"))
  assert.ok(reg.includes("navigate(asBusiness ? '/account' : after, { replace: true })"), 'a business sign-up still opens the account')
  assert.ok(reg.includes("toast.success(t('auth.welcome'))") && reg.includes('navigate(after, { replace: true })'), 'Google: a welcome that fits a new or existing account')
  assert.ok(src('pages/store/Login.tsx').includes('<Link to="/register" state={from ? { from } : undefined}'))
  assert.ok(src('pages/store/OrderConfirmation.tsx').includes("<Link to=\"/register\" state={{ from: '/account/orders' }}"))
  for (const l of ['en', 'fr', 'ar']) assert.match(src(`i18n/${l}.ts`), /\n {4}welcome: '/, `${l}: auth.welcome`)
})

test('Compare: a failed refresh keeps the products on screen, with Retry; remove buttons name the product', () => {
  const page = src('pages/store/Compare.tsx')
  assert.ok(!page.includes('QueryErrorState'), 'no full-page error')
  assert.ok(page.includes('{remote.isError ? (') && page.includes('onClick={() => remote.refetch()}'))
  assert.ok(page.includes("aria-label={t('ui.removeNamed', { label: p.name })}"))
})

test('order page → Add product: the server is asked once typing pauses', () => {
  const page = src('pages/store/OrderDetail.tsx')
  assert.ok(page.includes('window.setTimeout(() => setSearchQ(search.trim()), 300)'))
  assert.ok(page.includes("queryKey: ['order-add-products', searchQ]"))
})

test('shop: a bad ?page= shows page 1', () => {
  assert.ok(src('pages/store/Shop.tsx').includes("page: Math.max(1, Math.floor(Number(params.get('page')) || 1)),"))
  for (const bad of ['abc', '0', '-3', '']) assert.equal(Math.max(1, Math.floor(Number(bad) || 1)), 1, bad)
  assert.equal(Math.max(1, Math.floor(Number('2.7') || 1)), 2)
})

test('the site confirm window: no browser boxes, Cancel / Confirm in the reader language', async () => {
  const dialog = src('components/ui/ConfirmDialog.tsx')
  assert.ok(!/>\s*Cancel\s*</.test(dialog) && !dialog.includes("confirmLabel = 'Confirm'"), 'no fixed English words')
  assert.ok(dialog.includes("adminDialogText() ?? { cancel: t('ui.cancel'), confirm: t('ui.confirm') }"))
  for (const l of ['en', 'fr', 'ar']) {
    const ui = src(`i18n/${l}.ts`).split('\n  ui: {')[1].split('\n  },')[0]
    assert.match(ui, /\n {4}cancel: '/, `${l}: ui.cancel`)
    assert.match(ui, /\n {4}confirm: '/, `${l}: ui.confirm`)
  }
  for (const f of ['components/admin/OrderDepositPanel.tsx', 'components/admin/profit/ProfitExpensesTab.tsx', 'pages/admin/Profit.tsx']) {
    assert.ok(!src(f).includes('window.confirm('), `${f}: no browser box`)
  }
  assert.ok(src('components/admin/OrderDepositPanel.tsx').includes('onDelete={() => setPhotoToDelete(p.id)}'))
  // The admin language sets the window words
  const admin = await import(pathToFileURL(path.join(root, 'frontend/src/i18n/admin.ts')).href)
  const words = await import(pathToFileURL(path.join(root, 'frontend/src/lib/dialogText.ts')).href)
  admin.setCurrentAdminLang('fr')
  assert.deepEqual(words.adminDialogText(), { cancel: 'Annuler', confirm: admin.adminText('fr', 'move.confirmed') })
  admin.setCurrentAdminLang('en')
  assert.equal(words.adminDialogText().cancel, 'Cancel')
})

test('shop order pages do not load the admin texts', () => {
  const status = src('lib/orderStatus.ts')
  assert.ok(status.includes("import type { AdminKey } from '../i18n/admin'") && status.includes("import { at } from './adminAt'"))
  assert.doesNotMatch(status, /^import \{[^}]*\} from '\.\.\/i18n\/admin'/m, 'only a type import')
  assert.ok(src('i18n/admin.ts').includes('registerAdminAt(at)'))
  for (const f of ['pages/store/Orders.tsx', 'pages/store/OrderDetail.tsx', 'pages/store/TrackOrder.tsx']) {
    assert.doesNotMatch(src(f), /i18n\/admin'|adminLangStore/, f)
  }
})
