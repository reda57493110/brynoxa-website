// Becoming a business customer: a customer asks (at sign-up or from their account page) and waits
// for the owner — no discount before approval; or the owner picks an existing customer and makes
// them a business customer with a price tier. Applications are accepted / refused in Admin → Business.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const schemas = require(dist('validators/schemas'));
const { User } = require(dist('models/User'));
const Settings = require(dist('models/Settings'));
const ws = require(dist('services/wholesale.service'));

let doc;
const makeDoc = (over = {}) => {
  const d = {
    _id: '64a0000000000000000000aa',
    name: 'Hamza Tazi',
    role: 'customer',
    isActive: true,
    isGuest: false,
    customerType: 'retail',
    business: {},
    wholesale: { status: 'none' },
    activity: [],
    saved: 0,
    markModified() {},
    async save() {
      this.saved += 1;
    },
    ...over,
  };
  return d;
};
const q = (v) => {
  const p = Promise.resolve(v);
  p.select = () => q(v);
  return p;
};

beforeEach(() => {
  doc = makeDoc();
  User.findById = () => q(doc);
  User.findOne = () => q(doc);
  Settings.getSettingsCached = async () => ({ wholesaleTiers: [{ id: 'pro', name: 'Pro', discountPercent: 8 }] });
});

test('sign-up can carry a business request; the company name is required', () => {
  const base = { name: 'Hamza', email: 'h@mail.ma', password: 'Strong-pass-2026' };
  assert.ok(schemas.registerSchema.safeParse(base).success, 'a normal sign-up still works');
  const r = schemas.registerSchema.parse({ ...base, business: { companyName: ' Atlas SARL ', taxId: '0012' } });
  assert.deepEqual(r.business, { customerType: 'business', companyName: 'Atlas SARL', taxId: '0012' });
  assert.equal(schemas.registerSchema.safeParse({ ...base, business: { companyName: '' } }).success, false);
  assert.equal(schemas.businessApplicationSchema.safeParse({ companyName: 'X', customerType: 'vip' }).success, false);
  // Both sign-up paths pass the checked data on (Express and the Vercel function)
  const fn = fs.readFileSync(path.join(ROOT, 'api/_lib/auth-routes/account.js'), 'utf8');
  assert.match(fn, /const data = parseBody\(schemas\.registerSchema, body\);\s*\n\s*const result = await authService\.registerUser\(data\);/);
  const auth = fs.readFileSync(path.join(ROOT, 'backend/src/services/auth.service.ts'), 'utf8');
  assert.ok(auth.includes('if (input.business) fillApplication(user, input.business);'));
});

test('asking: the request waits for the owner, with no discount', async () => {
  const r = await ws.applyForBusiness(doc._id, { customerType: 'wholesale', companyName: 'Cyber Zone', taxId: '12', message: 'We resell PCs' });
  assert.equal(doc.wholesale.status, 'pending');
  assert.equal(doc.wholesale.requestedType, 'wholesale');
  assert.equal(doc.wholesale.applicationMessage, 'We resell PCs');
  assert.equal(doc.business.companyName, 'Cyber Zone');
  assert.equal(doc.customerType, 'retail', 'still retail until approved');
  assert.equal(r.terms, null, 'no business price yet');
  assert.match(doc.activity.at(-1).note, /Asked for a business account: Cyber Zone/);
});

test('asking is refused for guests, staff, and accounts already approved', async () => {
  doc = makeDoc({ isGuest: true });
  await assert.rejects(ws.applyForBusiness(doc._id, { companyName: 'X Co' }), /password first/);
  doc = makeDoc({ role: 'orders' });
  await assert.rejects(ws.applyForBusiness(doc._id, { companyName: 'X Co' }), /Only customer accounts/);
  doc = makeDoc({ wholesale: { status: 'approved', tierId: 'pro' } });
  await assert.rejects(ws.applyForBusiness(doc._id, { companyName: 'X Co' }), /already approved/);
});

test('the owner makes an existing customer a business customer: company saved, approved with a tier', async () => {
  await assert.rejects(ws.promoteToBusiness(doc._id, { companyName: 'Atlas', tierId: 'gold' }, '64a0000000000000000000bb'), /price tier/);
  await ws.promoteToBusiness(doc._id, { customerType: 'business', companyName: 'Atlas Conseil', contactName: 'Karim', taxId: '0099', tierId: 'pro', paymentTerms: '30 days' }, '64a0000000000000000000bb');
  assert.equal(doc.business.companyName, 'Atlas Conseil');
  assert.equal(doc.business.contactName, 'Karim');
  assert.equal(doc.customerType, 'business');
  assert.equal(doc.wholesale.status, 'approved');
  assert.equal(doc.wholesale.tierId, 'pro');
  assert.equal(doc.wholesale.paymentTerms, '30 days');
});

test('wired: routes, rate limit, staff log, Admin → Business applications, sign-up and account page', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'backend/src/routes/customer.routes.ts'), 'utf8');
  assert.match(routes, /router\.post\('\/wholesale\/apply', requireAuth, applyLimiter, validate\(businessApplicationSchema\), customer\.applyBusiness\)/);
  assert.match(routes, /router\.post\('\/admin\/business\/customers\/:id\/promote', requireAuth, requirePermission\('customers:write'\), validate\(promoteBusinessSchema\)/);
  const { describeStaffAction } = require(dist('utils/staffActions'));
  assert.equal(describeStaffAction('POST', 'admin/business/customers/abc/promote')?.action, 'Made a customer a business customer');
  const fe = (p) => fs.readFileSync(path.join(ROOT, 'frontend/src', p), 'utf8');
  const page = fe('pages/admin/Business.tsx');
  assert.ok(page.includes("<BusinessApplications items={data.data!.items.filter((c) => c.status === 'pending')} tiers={tiers} />"));
  assert.ok(page.includes('<MakeBusinessCustomer tiers={tiers}'));
  assert.ok(fe('pages/store/Register.tsx').includes("t('wholesale.registerAsBusiness')"));
  assert.ok(fe('components/account/WholesaleAccount.tsx').includes('wholesaleApi.apply('));
  for (const l of ['en', 'fr', 'ar']) assert.ok(fe(`i18n/${l}.ts`).includes('    registerAsBusiness:'), l);
});

test('the request is on the main account page (and still in Settings); staff never see it', () => {
  const fe = (p) => fs.readFileSync(path.join(ROOT, 'frontend/src', p), 'utf8');
  assert.ok(fe('pages/store/Account.tsx').includes('<WholesaleAccount className="mt-6 max-w-none" />'));
  assert.ok(fe('pages/store/AccountSettings.tsx').includes('<WholesaleAccount'));
  assert.ok(fe('components/account/WholesaleAccount.tsx').includes("enabled: Boolean(user && !user.isGuest && user.role === 'customer')"));
});
