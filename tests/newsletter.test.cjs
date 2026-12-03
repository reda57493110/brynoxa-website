// Newsletter (Admin → Inbox → Newsletter): signed unsubscribe links, the email is escaped and has
// an Unsubscribe link + one-click header, sent in groups of 100 (never twice to the same person),
// the daily email limit stops cleanly, at most 3 new newsletters a day, wired on both server paths.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const env = require(dist('config/env'));
const email = require(dist('services/email.service'));
const { NewsletterSubscriber, NewsletterCampaign } = require(dist('models/Contact'));
const { Product } = require(dist('models/Product'));
const Settings = require(dist('models/Settings'));
const nl = require(dist('services/newsletter.service'));

const id = (n) => String(n).padStart(24, '0');
let subs; // { _id, email, isActive, lastCampaign }
let campaigns;
let batches;
let batchResult;

const chain = (v) => {
  const q = { sort: () => q, limit: (n) => chain(v.slice(0, n)), select: () => q, populate: () => q, lean: async () => v };
  return q;
};
const matches = (s, f) => (f.isActive === undefined || s.isActive === f.isActive) && (!f.lastCampaign || String(s.lastCampaign) !== String(f.lastCampaign.$ne));

beforeEach(() => {
  subs = Array.from({ length: 150 }, (_, i) => ({ _id: id(i + 1), email: `c${i}@mail.ma`, isActive: true }));
  campaigns = [];
  batches = [];
  batchResult = 'sent';
  env.isEmailConfigured = () => true;
  email.sendEmailBatch = async (list, key) => {
    batches.push({ list, key });
    return batchResult;
  };
  Settings.getSettings = async () => ({ supportEmail: 'help@shop.ma' });
  Product.find = () => chain([]);
  NewsletterSubscriber.find = (f) => chain(subs.filter((s) => matches(s, f)));
  NewsletterSubscriber.countDocuments = async (f) => subs.filter((s) => matches(s, f)).length;
  NewsletterSubscriber.updateMany = async (f, u) => {
    const ids = f._id.$in.map(String);
    for (const s of subs) if (ids.includes(String(s._id))) Object.assign(s, u.$set);
  };
  NewsletterSubscriber.updateOne = async (f, u) => {
    const s = subs.find((x) => String(x._id) === String(f._id) && x.isActive);
    if (s) Object.assign(s, u.$set);
  };
  const doc = (d) => Object.assign(d, { save: async () => d });
  NewsletterCampaign.countDocuments = async () => campaigns.length;
  NewsletterCampaign.updateMany = async (_f, u) => campaigns.forEach((c) => !c.finishedAt && Object.assign(c, u.$set));
  NewsletterCampaign.create = async (d) => {
    const c = doc({ _id: id(9000 + campaigns.length), sent: 0, failed: 0, products: [], ...d });
    campaigns.push(c);
    return c;
  };
  NewsletterCampaign.findById = (cid) => {
    const c = campaigns.find((x) => String(x._id) === String(cid)) || null;
    const p = Promise.resolve(c);
    p.select = () => ({ lean: async () => c });
    return p;
  };
});

const draft = { subject: 'New <RTX> laptops', message: 'Hello <b>all</b>\n\nFresh stock.', productIds: [] };

test('unsubscribe links are signed: a changed id or token is refused', async () => {
  const t = nl.unsubscribeToken(id(1));
  assert.ok(nl.validUnsubscribe(id(1), t));
  assert.ok(!nl.validUnsubscribe(id(2), t), 'token of someone else');
  assert.ok(!nl.validUnsubscribe(id(1), t.slice(0, -1) + (t.at(-1) === 'A' ? 'B' : 'A')));
  assert.ok(!nl.validUnsubscribe('nope', t));
  assert.equal(await nl.unsubscribe(id(1), 'x'.repeat(32)), false);
  assert.equal(await nl.unsubscribe(id(1), t), true);
  assert.equal(subs[0].isActive, false, 'unsubscribed');
  const links = nl.unsubscribeLinks(id(1));
  assert.match(links.page, /\/unsubscribe\?id=0+1&t=/);
  assert.match(links.oneClick, /\/api\/v1\/newsletter\/unsubscribe\?id=/);
  assert.ok(!links.page.includes('@'), 'no email address in the link');
});

test('the email: text escaped, products as cards, an Unsubscribe link', () => {
  const html = nl.renderNewsletter(draft, [{ name: 'PC <X>', slug: 'pc-x', price: 9990, compareAtPrice: 10990, images: [{ url: '/api/v1/images/abc', isPrimary: true }] }], 'https://shop.ma/unsubscribe?id=1&t=2');
  assert.ok(!html.includes('<b>all</b>') && html.includes('&lt;b&gt;all&lt;/b&gt;'), 'message escaped');
  assert.ok(html.includes('PC &lt;X&gt;') && html.includes('/product/pc-x') && /9,990 DH/.test(html));
  assert.ok(html.includes('line-through'), 'old price shown');
  assert.ok(/src="https?:\/\/[^"]+\/api\/v1\/images\/abc"/.test(html), 'photo address made absolute');
  assert.ok(html.includes('href="https://shop.ma/unsubscribe?id=1&amp;t=2"') && html.includes('>Unsubscribe</a>'));
});

test('sent in groups of 100, each with its own unsubscribe link; continuing never repeats anyone', async () => {
  const first = await nl.sendNewsletter(draft, id(77));
  assert.deepEqual([first.sentNow, first.left], [100, 50]);
  assert.equal(batches[0].list.length, 100);
  const one = batches[0].list[0];
  assert.match(one.headers['List-Unsubscribe'], /^<https?:\/\/.+\/api\/v1\/newsletter\/unsubscribe\?id=0+1&t=.+>$/);
  assert.equal(one.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.ok(one.html.includes(`/unsubscribe?id=${id(1)}&amp;t=`), 'personal link');
  assert.notEqual(batches[0].list[1].html, one.html);
  assert.equal(one.replyTo, 'help@shop.ma');
  const next = await nl.continueNewsletter(first.campaignId);
  assert.deepEqual([next.sentNow, next.left, next.sent], [50, 0, 150]);
  const all = batches.flatMap((b) => b.list.map((e) => e.to));
  assert.equal(new Set(all).size, 150, 'everyone once');
  assert.ok(campaigns[0].finishedAt, 'finished');
  await assert.rejects(nl.continueNewsletter(first.campaignId), /finished/);
});

test('daily email limit: stops with a clear message, nobody marked as sent; a failure can be retried', async () => {
  batchResult = 'limit';
  await assert.rejects(nl.sendNewsletter(draft, id(77)), /daily limit/);
  assert.ok(subs.every((s) => !s.lastCampaign), 'nobody marked');
  batchResult = 'sent';
  const r = await nl.continueNewsletter(campaigns[0]._id);
  assert.equal(r.sentNow, 100);
  assert.equal(batches[0].key, batches[1].key, 'same group = same key: the email service drops a repeat');
});

test('refuses: nothing written, nobody subscribed, a 4th newsletter in 24 h; a new one ends the old one', async () => {
  await assert.rejects(nl.sendNewsletter({ subject: ' ', message: 'x' }, id(77)), /subject/);
  subs = [];
  await assert.rejects(nl.sendNewsletter(draft, id(77)), /Nobody has subscribed/);
  subs = [{ _id: id(1), email: 'a@b.ma', isActive: true }, { _id: id(2), email: 'b@b.ma', isActive: true }];
  batchResult = 'limit';
  await assert.rejects(nl.sendNewsletter(draft, id(77)));
  batchResult = 'sent';
  await nl.sendNewsletter(draft, id(77));
  assert.ok(campaigns[0].finishedAt, 'the unfinished older newsletter is closed (subscribers remember only the last one)');
  await nl.sendNewsletter(draft, id(77));
  await assert.rejects(nl.sendNewsletter(draft, id(77)), /3 newsletters/);
});

test('wired: Express routes, staff log, Vercel catch-all, the unsubscribe page, reset, the admin tab', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'backend/src/routes/commerce.routes.ts'), 'utf8');
  assert.match(routes, /router\.post\('\/newsletter\/unsubscribe', contactLimiter, misc\.newsletterUnsubscribe\)/);
  assert.match(routes, /router\.post\('\/admin\/newsletter\/send', requireAuth, requirePermission\('messages'\), newsletterLimiter, validate\(newsletterDraftSchema\), misc\.newsletterSend\)/);
  assert.match(routes, /router\.post\('\/admin\/newsletter\/:id\/continue', requireAuth, requirePermission\('messages'\)/);
  const { describeStaffAction } = require(dist('utils/staffActions'));
  if (describeStaffAction) {
    assert.equal(describeStaffAction('POST', 'admin/newsletter/send')?.action, 'Sent a newsletter');
    assert.equal(describeStaffAction('POST', 'admin/newsletter/preview'), null);
  }
  // Vercel: /api/v1/newsletter/unsubscribe is not caught by the contact function → full Express app
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const rule = vercel.rewrites.find((r) => r.source === '/api/v1/newsletter');
  assert.ok(rule && !new RegExp(`^${rule.source}$`).test('/api/v1/newsletter/unsubscribe'));
  assert.match(fs.readFileSync(path.join(ROOT, 'api/v1/admin.js'), 'utf8'), /await delegateToExpress\(req, res, route, query\);\r?\n {2}\} catch/, 'unknown admin routes go to Express');
  const router = fs.readFileSync(path.join(ROOT, 'frontend/src/app/router.tsx'), 'utf8');
  assert.ok(router.includes('<Route path="unsubscribe" element={<S><Unsubscribe /></S>} />'));
  const reset = fs.readFileSync(path.join(ROOT, 'backend/src/services/resetData.service.ts'), 'utf8');
  assert.ok(reset.includes("count('newsletters', await NewsletterCampaign.deleteMany({}));"));
  assert.ok(fs.readFileSync(path.join(ROOT, 'frontend/src/pages/admin/Messages.tsx'), 'utf8').includes('<NewsletterComposer />'));
  for (const l of ['en', 'fr', 'ar']) assert.ok(fs.readFileSync(path.join(ROOT, `frontend/src/i18n/${l}.ts`), 'utf8').includes('unsubDone:'), l);
});
