// Contact page → "Send a message": a topic guides the customer (what to write, an example, a link
// that may answer at once), the order number and a WhatsApp number are optional and reach the
// admin Inbox on both server paths; texts exist in the 3 languages.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const { contactSchema } = require(dist('validators/schemas'));
const base = { name: 'Youssef', email: 'y@mail.ma', subject: 'Order help', message: 'Hello, my order is late.' };

test('order number and WhatsApp number are optional, kept, and limited in length', () => {
  assert.ok(contactSchema.safeParse(base).success, 'without them');
  const r = contactSchema.parse({ ...base, orderNumber: ' BRX-20261009-K7M2Q1 ', phone: '06 12 34 56 71' });
  assert.equal(r.orderNumber, 'BRX-20261009-K7M2Q1');
  assert.equal(r.phone, '06 12 34 56 71');
  assert.equal(contactSchema.safeParse({ ...base, orderNumber: 'x'.repeat(41) }).success, false);
  assert.equal(contactSchema.safeParse({ ...base, phone: '1'.repeat(31) }).success, false);
  const { ContactMessage } = require(dist('models/Contact'));
  for (const f of ['orderNumber', 'phone']) assert.ok(ContactMessage.schema.path(f), `saved: ${f}`);
  // The Vercel function validates with the same schema before saving
  const fn = fs.readFileSync(path.join(ROOT, 'api/v1/contact.js'), 'utf8');
  assert.match(fn, /parseBody\(schemas\.contactSchema, body\)/);
});

test('the form: 6 topics, each with a tip and an example; order number asked when it helps; quick links exist', () => {
  const page = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/store/Contact.tsx'), 'utf8');
  assert.ok(page.includes("const CONTACT_TOPICS = ['order', 'warranty', 'return', 'advice', 'bulk', 'other'] as const"));
  assert.ok(page.includes("const ORDER_TOPICS: ContactTopic[] = ['order', 'warranty', 'return']"));
  assert.ok(page.includes("params.get('topic')") && page.includes("params.get('order')"), '/contact?topic=…&order=… opens it ready');
  for (const to of ['/track-order', '/services/returns', '/services/warranty']) assert.ok(page.includes(`to="${to}"`), to);
  const site = fs.readFileSync(path.join(ROOT, 'frontend/src/lib/site.ts'), 'utf8');
  assert.ok(site.includes("slug: 'returns'") && site.includes("slug: 'warranty'"), 'the service pages linked exist');
  const keys = [...page.matchAll(/'(contact\.[a-zA-Z]+)'/g)].map((m) => m[1].split('.')[1]);
  assert.ok(keys.length > 30);
  for (const l of ['en', 'fr', 'ar']) {
    const text = fs.readFileSync(path.join(ROOT, `frontend/src/i18n/${l}.ts`), 'utf8');
    const block = text.slice(text.indexOf('\n  contact: {'));
    for (const k of new Set(keys)) assert.ok(new RegExp(`\\n    ${k}: '`).test(block), `${l}: contact.${k}`);
  }
});

test('the admin Inbox shows the order (link to Orders) and a WhatsApp button', () => {
  const inbox = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/admin/Messages.tsx'), 'utf8');
  assert.ok(inbox.includes('/admin/orders?q=${encodeURIComponent(m.orderNumber)}'));
  assert.ok(inbox.includes('waNumber(m.phone)'));
});

test('writing as a business: company required, details kept, shown in the Inbox', () => {
  const ok = contactSchema.parse({ ...base, business: { company: ' Atlas Conseil SARL ', ice: '001234567000089', quantity: '12 laptops', city: 'Casablanca', invoice: true } });
  assert.deepEqual(ok.business, { company: 'Atlas Conseil SARL', ice: '001234567000089', quantity: '12 laptops', city: 'Casablanca', invoice: true });
  assert.equal(contactSchema.safeParse({ ...base, business: { company: '' } }).success, false, 'company needed');
  assert.equal(contactSchema.safeParse({ ...base, business: { company: 'Atlas', ice: '1'.repeat(21) } }).success, false);
  const { ContactMessage } = require(dist('models/Contact'));
  assert.ok(ContactMessage.schema.path('business'), 'saved');
  const page = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/store/Contact.tsx'), 'utf8');
  assert.ok(page.includes("const business = topic === 'bulk'") && page.includes('role="radiogroup"'), 'Customer / Business switch');
  assert.ok(page.includes("if (business && company.trim().length < 2) next.company = t('contact.errCompany')"));
  const inbox = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/admin/Messages.tsx'), 'utf8');
  assert.ok(inbox.includes("[tr('mkt.msg.company'), m.business.company]") && fs.readFileSync(path.join(ROOT, 'frontend/src/i18n/adminText/marketing.ts'), 'utf8').includes("'mkt.msg.company': 'Company'"));
});
