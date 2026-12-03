import crypto from 'crypto';
import mongoose from 'mongoose';
import { env, isEmailConfigured } from '../config/env';
import { NewsletterCampaign, NewsletterSubscriber } from '../models/Contact';
import { Product } from '../models/Product';
import { getSettings } from '../models/Settings';
import { User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { escapeHtml, sendEmail, sendEmailBatch } from './email.service';
import { button, formatMad, paragraphs, renderEmail, siteUrl, toPlainText } from './emailTemplate';

/**
 * Admin → Inbox → Newsletter: the shop writes a short email (text + up to 6 products) and sends it
 * to everyone who subscribed on the Contact page. Each email has a personal unsubscribe link (and
 * the one-click unsubscribe header Gmail / Outlook show). Sent in groups of up to 100: one email
 * service call, and the free plan's daily limit — a longer list continues with "Continue sending".
 */

export const NEWSLETTER_BATCH = 100;
export const MAX_NEWSLETTER_PRODUCTS = 6;
/** New newsletters a day (a stolen staff account cannot flood the subscribers) */
export const NEWSLETTERS_PER_DAY = 3;

type Draft = { subject: string; message: string; productIds?: string[] };

/** Proof that an unsubscribe link was made by the shop for this subscriber (no login needed) */
export function unsubscribeToken(subscriberId: string) {
  return crypto.createHmac('sha256', env.JWT_ACCESS_SECRET).update(`newsletter-unsub:${subscriberId}`).digest('base64url').slice(0, 32);
}

export function validUnsubscribe(id: unknown, token: unknown) {
  if (typeof id !== 'string' || typeof token !== 'string' || !mongoose.isValidObjectId(id)) return false;
  const want = Buffer.from(unsubscribeToken(id));
  const got = Buffer.from(token);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** The page the link in the email opens, and the address mail apps call for one-click unsubscribe */
export function unsubscribeLinks(subscriberId: string) {
  const q = `id=${subscriberId}&t=${unsubscribeToken(subscriberId)}`;
  return { page: siteUrl(`/unsubscribe?${q}`), oneClick: siteUrl(`/api/v1/newsletter/unsubscribe?${q}`) };
}

/** Unsubscribes one address from a link in an email. Returns false for a wrong / old link. */
export async function unsubscribe(id: unknown, token: unknown) {
  if (!validUnsubscribe(id, token)) return false;
  await NewsletterSubscriber.updateOne({ _id: id, isActive: true }, { $set: { isActive: false, unsubscribedAt: new Date() } });
  return true;
}

type EmailProduct = { name: string; slug: string; price: number; compareAtPrice?: number; images?: { url: string; isPrimary?: boolean }[] };

async function loadProducts(ids: string[] = []) {
  const clean = [...new Set(ids.filter((id) => mongoose.isValidObjectId(id)))].slice(0, MAX_NEWSLETTER_PRODUCTS);
  if (!clean.length) return [];
  const found = (await Product.find({ _id: { $in: clean }, isActive: true }).select('name slug price compareAtPrice images').lean()) as unknown as (EmailProduct & { _id: unknown })[];
  // In the order the staff member chose
  return clean.map((id) => found.find((p) => String(p._id) === id)).filter(Boolean) as EmailProduct[];
}

const absolute = (url: string) => (url.startsWith('/') ? siteUrl(url) : url);

/** Products as a 2-column grid of cards (tables: works in Gmail, Outlook, phone mail apps) */
export function productGrid(products: EmailProduct[]) {
  if (!products.length) return '';
  const card = (p: EmailProduct) => {
    const img = p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url;
    const link = siteUrl(`/product/${encodeURIComponent(p.slug)}`);
    const old = p.compareAtPrice && p.compareAtPrice > p.price ? ` <span style="color:#8a97a3;text-decoration:line-through;font-weight:500;font-size:13px;">${formatMad(p.compareAtPrice)}</span>` : '';
    return `<td width="50%" valign="top" style="padding:6px;">
      <a href="${escapeHtml(link)}" style="display:block;text-decoration:none;color:#0c1218;border:1px solid #e6ebef;border-radius:12px;overflow:hidden;">
        <span style="display:block;height:160px;line-height:160px;text-align:center;background:#ffffff;">${img ? `<img src="${escapeHtml(absolute(img))}" alt="" style="display:inline-block;vertical-align:middle;max-width:100%;max-height:160px;width:auto;height:auto;border:0;" />` : ''}</span>
        <span style="display:block;padding:10px 12px 12px;">
          <span style="display:block;font-size:14px;line-height:1.35;font-weight:600;">${escapeHtml(p.name)}</span>
          <span style="display:block;margin-top:6px;font-size:15px;font-weight:800;">${formatMad(p.price)}${old}</span>
        </span>
      </a>
    </td>`;
  };
  const rows: string[] = [];
  for (let i = 0; i < products.length; i += 2) {
    rows.push(`<tr>${card(products[i])}${products[i + 1] ? card(products[i + 1]) : '<td width="50%"></td>'}</tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px -6px 4px;border-collapse:separate;">${rows.join('')}</table>`;
}

/** The newsletter email; `unsubscribeUrl` is personal (a preview uses '#') */
export function renderNewsletter(draft: Draft, products: EmailProduct[], unsubscribeUrl: string) {
  return renderEmail({
    heading: draft.subject,
    preheader: draft.message.slice(0, 120),
    body: [
      paragraphs(draft.message),
      productGrid(products),
      button('Visit the shop', siteUrl('/shop')),
      `<p style="margin:18px 0 6px;font-size:12px;line-height:1.6;color:#5a6a7a;">You get this email because you subscribed on our website. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#5a6a7a;text-decoration:underline;">Unsubscribe</a></p>`,
    ].join(''),
  });
}

function cleanDraft(d: Draft): Draft {
  const subject = String(d.subject || '').trim();
  const message = String(d.message || '').trim();
  if (!subject) throw new ApiError(400, 'Write a subject');
  if (!message) throw new ApiError(400, 'Write a message');
  return { subject, message, productIds: d.productIds ?? [] };
}

/** What the email looks like (no sending) */
export async function previewNewsletter(draft: Draft) {
  const d = cleanDraft(draft);
  return { html: renderNewsletter(d, await loadProducts(d.productIds), '#') };
}

/** One copy to the staff member's own address, to check it in a real mailbox */
export async function sendNewsletterTest(draft: Draft, staffId: string) {
  if (!isEmailConfigured()) throw new ApiError(503, 'Email is not set up on the server (RESEND_API_KEY and EMAIL_FROM).');
  const d = cleanDraft(draft);
  const me = await User.findById(staffId).select('email');
  if (!me?.email) throw new ApiError(400, 'Your account has no email address');
  const html = renderNewsletter(d, await loadProducts(d.productIds), siteUrl('/'));
  const ok = await sendEmail({ to: me.email, subject: `[Test] ${d.subject}`, html, text: toPlainText(html) });
  if (!ok) throw new ApiError(502, 'The email service did not accept the test email. Check the server logs.');
  return { sentTo: me.email };
}

/** Sends the next group (≤ 100) of subscribers who have not received this newsletter yet */
async function sendNextGroup(campaignId: string) {
  const campaign = await NewsletterCampaign.findById(campaignId);
  if (!campaign) throw new ApiError(404, 'Newsletter not found');
  const group = await NewsletterSubscriber.find({ isActive: true, lastCampaign: { $ne: campaign._id } })
    .sort({ _id: 1 })
    .limit(NEWSLETTER_BATCH)
    .select('_id email')
    .lean();
  if (group.length) {
    const products = await loadProducts(campaign.products.map(String));
    const settings = await getSettings();
    const draft = { subject: campaign.subject, message: campaign.message };
    const emails = group.map((s) => {
      const links = unsubscribeLinks(String(s._id));
      const html = renderNewsletter(draft, products, links.page);
      return {
        to: s.email,
        subject: campaign.subject,
        html,
        text: toPlainText(html),
        replyTo: settings.supportEmail || undefined,
        headers: { 'List-Unsubscribe': `<${links.oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      };
    });
    // Same group twice (a double click) = same key: the email service drops the repeat
    const key = `newsletter-${campaign._id}-${crypto.createHash('sha256').update(group.map((s) => String(s._id)).join(',')).digest('hex').slice(0, 24)}`;
    const result = await sendEmailBatch(emails, key);
    if (result === 'limit') throw new ApiError(429, 'The email service’s daily limit is reached. Click “Continue sending” tomorrow — nobody gets it twice.');
    if (result === 'failed') {
      campaign.failed += group.length;
      await campaign.save();
      throw new ApiError(502, 'The email service did not accept this group. Try “Continue sending” in a few minutes.');
    }
    await NewsletterSubscriber.updateMany({ _id: { $in: group.map((s) => s._id) } }, { $set: { lastCampaign: campaign._id } });
    campaign.sent += group.length;
  }
  const left = await NewsletterSubscriber.countDocuments({ isActive: true, lastCampaign: { $ne: campaign._id } });
  if (!left && !campaign.finishedAt) campaign.finishedAt = new Date();
  await campaign.save();
  return { campaignId: String(campaign._id), sentNow: group.length, sent: campaign.sent, left };
}

/** A new newsletter: saved, then the first group sent */
export async function sendNewsletter(draft: Draft, staffId: string) {
  if (!isEmailConfigured()) throw new ApiError(503, 'Email is not set up on the server (RESEND_API_KEY and EMAIL_FROM).');
  const d = cleanDraft(draft);
  const subscribers = await NewsletterSubscriber.countDocuments({ isActive: true });
  if (!subscribers) throw new ApiError(400, 'Nobody has subscribed yet');
  const today = await NewsletterCampaign.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
  if (today >= NEWSLETTERS_PER_DAY) throw new ApiError(429, `${NEWSLETTERS_PER_DAY} newsletters were already sent in the last 24 hours. Please wait before sending another.`);
  const products = await loadProducts(d.productIds);
  // Only the newest newsletter can continue (each subscriber remembers only the last one received)
  await NewsletterCampaign.updateMany({ finishedAt: { $exists: false } }, { $set: { finishedAt: new Date() } });
  const campaign = await NewsletterCampaign.create({
    subject: d.subject,
    message: d.message,
    products: products.length ? (d.productIds ?? []).filter((id) => mongoose.isValidObjectId(id)).slice(0, MAX_NEWSLETTER_PRODUCTS) : [],
    sentBy: staffId,
  });
  return sendNextGroup(String(campaign._id));
}

/** "Continue sending": the next group of a newsletter that did not reach everyone yet */
export async function continueNewsletter(campaignId: string) {
  if (!mongoose.isValidObjectId(campaignId)) throw new ApiError(404, 'Newsletter not found');
  if (!isEmailConfigured()) throw new ApiError(503, 'Email is not set up on the server (RESEND_API_KEY and EMAIL_FROM).');
  const campaign = await NewsletterCampaign.findById(campaignId).select('finishedAt').lean();
  if (!campaign) throw new ApiError(404, 'Newsletter not found');
  if (campaign.finishedAt) throw new ApiError(400, 'This newsletter is finished (or a newer one was sent)');
  return sendNextGroup(campaignId);
}

/** Subscribers count and the past newsletters (with how many are still waiting for each) */
export async function newsletterOverview() {
  const [subscribers, unsubscribed, campaigns] = await Promise.all([
    NewsletterSubscriber.countDocuments({ isActive: true }),
    NewsletterSubscriber.countDocuments({ isActive: false }),
    NewsletterCampaign.find({}).sort({ createdAt: -1 }).limit(20).populate('sentBy', 'name').lean(),
  ]);
  const items = await Promise.all(
    campaigns.map(async (c) => ({
      _id: String(c._id),
      subject: c.subject,
      message: c.message,
      products: (c.products || []).map(String),
      sent: c.sent,
      failed: c.failed,
      sentBy: (c.sentBy as unknown as { name?: string } | null)?.name || '',
      createdAt: c.createdAt,
      finishedAt: c.finishedAt,
      left: c.finishedAt ? 0 : await NewsletterSubscriber.countDocuments({ isActive: true, lastCampaign: { $ne: c._id } }),
    }))
  );
  return { subscribers, unsubscribed, batch: NEWSLETTER_BATCH, maxProducts: MAX_NEWSLETTER_PRODUCTS, emailReady: isEmailConfigured(), campaigns: items };
}
