// The whole admin speaks English, French and Darija (Dec 2026): every admin page and component
// with text reads it through useAdminT / at(); every admin text file has the same keys in the three
// languages; data-file names (spec fields, setup names, accessory kinds) follow the admin language.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const fe = (p: string) => path.join(root, 'frontend/src', p)
const src = (p: string) => fs.readFileSync(fe(p), 'utf8')

// Pieces with no text of their own (they show what their parent passes)
const NO_TEXT = ['components/admin/AdminHeader.tsx', 'components/admin/OrderThumbs.tsx', 'components/admin/Panel.tsx', 'components/admin/StaffLink.tsx']

test('every admin page and component with text is translated', () => {
  const files = ['pages/admin', 'components/admin']
    .flatMap((d) => fs.readdirSync(fe(d), { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`.replace(/\\/g, '/')))
  const missing = files.filter((f) => !NO_TEXT.includes(f) && !/useAdminT\(|\bat\(|\btr\(/.test(src(f)))
  assert.deepEqual(missing, [], 'admin files without translations')
})

test('each admin text file: same keys in English, French and Darija', async () => {
  for (const f of fs.readdirSync(fe('i18n/adminText')).filter((x) => x.endsWith('.ts'))) {
    const m = await import(`../frontend/src/i18n/adminText/${f}`)
    const en = Object.keys(m.en).sort()
    assert.deepEqual(Object.keys(m.fr).sort(), en, `${f}: fr`)
    assert.deepEqual(Object.keys(m.ar).sort(), en, `${f}: ar`)
    assert.ok(Object.values(m.ar as Record<string, string>).filter((v) => /[؀-ۿ]/.test(v)).length > en.length * 0.8, `${f}: Arabic is written in Arabic`)
  }
})

test('names from data files follow the admin language', () => {
  for (const f of ['components/admin/SpecsEditor.tsx', 'components/admin/VariantRows.tsx', 'components/admin/VariantsPanel.tsx', 'pages/admin/ProductForm.tsx', 'components/admin/productForm/ProductBasicsSection.tsx', 'components/admin/productForm/ProductVisibilitySection.tsx']) {
    assert.doesNotMatch(src(f), /\.label\.en\b/, `${f}: spec names in the admin language`)
  }
  assert.ok(src('components/admin/productForm/ProductVisibilitySection.tsx').includes('shopTexts.setups[s].name'), 'setup names')
  for (const f of ['components/admin/completeSetup/setupProduct.ts', 'components/admin/SetupPreview.tsx']) assert.ok(src(f).includes('adminShopTexts().setupKind[key]'), `${f}: accessory kinds`)
  assert.ok(src('store/adminLangStore.ts').includes('void loadLocale(lang).then('), 'the shop dictionary of the admin language is loaded')
  assert.ok(src('api/teamActivityApi.ts').includes("at('common.ago.min', { n: min })"), '"5 min ago" translated')
})

test('admin search: typed symbols are escaped before highlighting', () => {
  assert.ok(src('components/admin/AdminSearch.tsx').includes(".map((w) => w.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'))"))
})
