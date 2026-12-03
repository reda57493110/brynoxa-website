import { waitUntil } from '@vercel/functions';
import { getSettingsCached } from '../models/Settings';
import { User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import type { WholesaleTerms } from '../utils/wholesale';
import { sendEmail } from './email.service';
import { button, paragraphs, renderEmail, siteUrl, toPlainText } from './emailTemplate';

/**
 * Wholesale pricing a customer is entitled to right now, or null.
 * Only approved wholesale/business accounts with an existing tier get a discount —
 * choosing a type or applying never grants it.
 */
export async function getWholesaleTerms(userId?: string | null): Promise<WholesaleTerms | null> {
  if (!userId) return null;
  const user = await User.findById(userId).select('customerType wholesale isActive role isGuest');
  if (!user || user.role !== 'customer' || !user.isActive) return null;
  // A guest is found by phone or email alone, so anyone typing them would get the discount
  if (user.isGuest) return null;
  if (user.customerType === 'retail' || user.wholesale?.status !== 'approved' || !user.wholesale.tierId) {
    return null;
  }
  const tier = (await getSettingsCached()).wholesaleTiers?.find((t) => t.id === user.wholesale.tierId);
  if (!tier || !(tier.discountPercent > 0)) return null;
  return { tierId: tier.id, tierName: tier.name, discountPercent: tier.discountPercent };
}

/** What the customer's account page shows about wholesale. */
export async function getMyWholesale(userId: string) {
  const user = await User.findById(userId).select('customerType wholesale business');
  if (!user) throw new ApiError(404, 'Account not found');
  const terms = await getWholesaleTerms(userId);
  return {
    customerType: user.customerType,
    status: user.wholesale?.status ?? 'none',
    requestedType: user.wholesale?.requestedType,
    requestedAt: user.wholesale?.requestedAt,
    rejectionReason: user.wholesale?.status === 'rejected' ? user.wholesale.rejectionReason : undefined,
    paymentTerms: user.wholesale?.status === 'approved' ? user.wholesale.paymentTerms : undefined,
    business: user.business,
    terms,
  };
}

export type BusinessApplication = {
  customerType?: 'business' | 'wholesale';
  companyName: string;
  taxId?: string;
  phone?: string;
  address?: string;
  message?: string;
};

type ApplicantDoc = InstanceType<typeof User> & { activity?: { type: string; note: string; at: Date }[] };

/** Writes a business application on an account (no discount until the owner approves it) */
export function fillApplication(user: ApplicantDoc, input: BusinessApplication, now = new Date()) {
  user.business = {
    ...(user.business ?? {}),
    companyName: input.companyName.trim(),
    ...(input.taxId?.trim() ? { taxId: input.taxId.trim() } : {}),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    ...(input.address?.trim() ? { address: input.address.trim() } : {}),
  };
  user.wholesale = {
    ...(user.wholesale ?? { status: 'none' }),
    status: 'pending',
    requestedType: input.customerType ?? 'business',
    applicationMessage: input.message?.trim() || undefined,
    requestedAt: now,
    rejectionReason: undefined,
  };
  user.activity?.push({ type: 'wholesale-apply', note: `Asked for a business account: ${input.companyName.trim()}`, at: now });
  user.markModified('wholesale');
  user.markModified('business');
}

/** A signed-in customer asks for a business account (account page). Owner decides in Admin → Business. */
export async function applyForBusiness(userId: string, input: BusinessApplication) {
  const user = (await User.findById(userId).select('+activity')) as ApplicantDoc | null;
  if (!user || user.role !== 'customer' || !user.isActive) throw new ApiError(403, 'Only customer accounts can ask for a business account');
  if (user.isGuest) throw new ApiError(403, 'Create your account with a password first');
  if (user.wholesale?.status === 'approved') throw new ApiError(400, 'Your business account is already approved');
  fillApplication(user, input);
  await user.save();
  return getMyWholesale(userId);
}

/**
 * The owner makes an existing customer a business customer (Admin → Business → "Make a business
 * customer"): company details saved, then approved with a price tier — like accepting an application.
 */
export async function promoteToBusiness(
  customerId: string,
  input: BusinessApplication & { contactName?: string; tierId: string; paymentTerms?: string },
  actorId: string
) {
  const user = await User.findOne({ _id: customerId, role: 'customer' }).select('business isGuest');
  if (!user) throw new ApiError(404, 'Customer not found');
  if (!(await getSettingsCached()).wholesaleTiers?.some((t) => t.id === input.tierId)) {
    throw new ApiError(400, 'Choose a price tier (create tiers in Settings → Wholesale first)');
  }
  user.business = {
    ...(user.business ?? {}),
    companyName: input.companyName.trim(),
    ...(input.contactName?.trim() ? { contactName: input.contactName.trim() } : {}),
    ...(input.taxId?.trim() ? { taxId: input.taxId.trim() } : {}),
    ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    ...(input.address?.trim() ? { address: input.address.trim() } : {}),
  };
  user.markModified('business');
  await user.save();
  return reviewWholesale(customerId, { action: 'approve', tierId: input.tierId, paymentTerms: input.paymentTerms, customerType: input.customerType ?? 'business' }, actorId);
}

/** Staff decision on a wholesale account. Logged on the customer's activity timeline. */
export async function reviewWholesale(
  customerId: string,
  input: { action: 'approve' | 'reject' | 'revoke'; tierId?: string; paymentTerms?: string; reason?: string; customerType?: 'wholesale' | 'business' },
  actorId: string
) {
  const user = await User.findOne({ _id: customerId, role: 'customer' }).select('+activity');
  if (!user) throw new ApiError(404, 'Customer not found');
  const tiers = (await getSettingsCached()).wholesaleTiers ?? [];
  const now = new Date();
  let note = '';

  if (input.action === 'approve') {
    const tier = tiers.find((t) => t.id === input.tierId);
    if (!tier) throw new ApiError(400, 'Choose a wholesale pricing tier (create tiers in Settings first)');
    const type = input.customerType ?? user.wholesale?.requestedType ?? 'wholesale';
    user.customerType = type;
    user.wholesale = {
      ...(user.wholesale ?? { status: 'none' }),
      status: 'approved',
      tierId: tier.id,
      paymentTerms: input.paymentTerms?.trim() || user.wholesale?.paymentTerms,
      reviewedAt: now,
      reviewedBy: actorId as never,
      rejectionReason: undefined,
    };
    note = `Approved as ${type} — ${tier.name} (−${tier.discountPercent}%)`;
  } else if (input.action === 'reject') {
    if (!input.reason?.trim()) throw new ApiError(400, 'Give a short reason for the customer');
    user.wholesale = {
      ...(user.wholesale ?? { status: 'none' }),
      status: 'rejected',
      rejectionReason: input.reason.trim(),
      reviewedAt: now,
      reviewedBy: actorId as never,
    };
    note = `Wholesale application rejected: ${input.reason.trim()}`;
  } else {
    user.customerType = 'retail';
    user.wholesale = { ...(user.wholesale ?? { status: 'none' }), status: 'none', tierId: undefined, reviewedAt: now, reviewedBy: actorId as never };
    note = 'Wholesale access removed — back to retail prices';
  }

  user.activity.push({ type: `wholesale-${input.action}`, note, at: now, by: actorId as never });
  user.markModified('wholesale');
  await user.save();

  if (input.action !== 'revoke' && user.email) {
    const approved = input.action === 'approve';
    const html = renderEmail({
      heading: approved ? 'Your wholesale account is approved' : 'About your wholesale application',
      preheader: approved ? 'Wholesale prices now apply when you are signed in.' : 'An update on your wholesale application.',
      body: [
        paragraphs(`Hi ${user.name.split(/\s+/)[0]},`),
        paragraphs(
          approved
            ? 'Good news — your Brynoxa wholesale account is approved. Your wholesale prices apply automatically at checkout whenever you are signed in.'
            : `Thank you for your interest in a Brynoxa wholesale account. We are not able to approve it at this time.\n\nReason: ${input.reason?.trim()}\n\nYou can keep ordering at our regular prices, and contact us on WhatsApp if you have questions.`
        ),
        button(approved ? 'Start shopping' : 'Visit Brynoxa', siteUrl(approved ? '/shop' : '/')),
      ].join(''),
    });
    waitUntil(
      sendEmail({
        to: user.email,
        subject: approved ? 'Your Brynoxa wholesale account is approved' : 'Your Brynoxa wholesale application',
        html,
        text: toPlainText(html),
        idempotencyKey: `wholesale-${input.action}/${String(user._id)}/${now.getTime()}`,
      })
        .catch((e) => console.error('Wholesale decision email failed', e))
        .then(() => undefined)
    );
  }
  return user;
}
