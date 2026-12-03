import mongoose from 'mongoose';
import { hasPermission, type Permission } from '../permissions';
import { BLOCKED_PASSWORD_MESSAGE, isBlockedPassword } from '../utils/blockedPasswords';
import { newMfaGraceUntil } from '../utils/mfaPolicy';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { Review } from '../models/Review';
import { Wishlist } from '../models/Wishlist';
import { Notification } from '../models/Notification';
import { ContactMessage, NewsletterSubscriber } from '../models/Contact';
import { ApiError } from '../utils/ApiError';
import { isEmailConfigured, isProd } from '../config/env';
import { sendVerificationEmail } from './auth.service';
import { isStaffRole, STAFF_ROLES, type StaffRole } from '../permissions';
import { STORE_TIMEZONE } from './dashboard.service';
import { attentionFilter } from '../utils/orderStatus';
import { deleteReason } from '../utils/deleteReason';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DASHBOARD_CACHE_MS = 45_000;
let dashboardCache: { at: number; data: Awaited<ReturnType<typeof buildDashboardStats>> | null } = {
  at: 0,
  data: null,
};

export function invalidateDashboardCache() {
  dashboardCache = { at: 0, data: null };
}

export async function getDashboardStats() {
  const now = Date.now();
  if (dashboardCache.data && now - dashboardCache.at < DASHBOARD_CACHE_MS) {
    return dashboardCache.data;
  }
  const data = await buildDashboardStats();
  dashboardCache = { at: now, data };
  return data;
}

/**
 * Counts for the admin shell and dashboard (badges, order pipeline, catalog, stock).
 * Money figures live in dashboard.service (salesAnalytics), which follows the sales rules.
 */
async function buildDashboardStats() {
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: STORE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const lowExpr = { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] };

  // Separate small queries, each served by an index (a $facet reads every order in full)
  const [byStatus, attention, todayStats, customerCount, productStats, unreadMessages, recentOrders] =
    await Promise.all([
      // Counts per status from the { orderStatus, createdAt } index alone
      Order.aggregate<{ _id: string; count: number }>([
        { $sort: { orderStatus: 1 } },
        { $group: { _id: '$orderStatus', count: { $sum: 1 } } },
      ]),
      Order.countDocuments(attentionFilter()),
      // Orders placed today in the store's timezone (not the server's); the last 2 days by index
      Order.aggregate<{ orders: number; total: number }>([
        { $match: { createdAt: { $gte: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) }, orderStatus: { $ne: 'cancelled' } } },
        { $addFields: { day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: STORE_TIMEZONE } } } },
        { $match: { day: todayKey } },
        { $group: { _id: null, orders: { $sum: 1 }, total: { $sum: '$pricing.total' } } },
      ]),
      User.countDocuments({ role: 'customer' }),
      Product.aggregate([
        {
          $facet: {
            productCount: [{ $count: 'n' }],
            activeProducts: [{ $match: { isActive: true } }, { $count: 'n' }],
            // Same rules as the Inventory page: low = 1..alert level, out = nothing sellable
            lowStock: [{ $match: { stock: { $gt: 0 }, $expr: lowExpr } }, { $count: 'n' }],
            outOfStock: [{ $match: { stock: { $lte: 0 } } }, { $count: 'n' }],
            lowStockProducts: [
              { $match: { $expr: lowExpr } },
              { $sort: { isActive: -1, stock: 1, name: 1 } },
              { $limit: 6 },
              { $project: { name: 1, variantLabel: 1, sku: 1, stock: 1, slug: 1, images: { $slice: ['$images', 1] }, lowStockThreshold: 1, isActive: 1 } },
            ],
          },
        },
      ]),
      ContactMessage.countDocuments({ status: 'new' }),
      Order.find()
        .sort({ createdAt: -1 })
        .limit(6)
        .populate('user', 'name')
        .select('orderNumber orderStatus paymentStatus pricing.total createdAt user shippingAddress.fullName')
        .lean(),
    ]);

  const productsFacet = productStats[0] || {};
  const n = (rows?: { n: number }[]) => rows?.[0]?.n || 0;

  const statusMap: Record<string, number> = {};
  for (const row of byStatus) {
    statusMap[row._id] = row.count;
  }

  return {
    todayOrders: todayStats[0]?.orders || 0,
    todayOrderValue: todayStats[0]?.total || 0,
    orderCount: byStatus.reduce((sum, row) => sum + row.count, 0),
    pendingOrders: statusMap.pending || 0,
    attentionOrders: attention,
    customerCount,
    productCount: n(productsFacet.productCount),
    activeProducts: n(productsFacet.activeProducts),
    lowStock: n(productsFacet.lowStock),
    outOfStock: n(productsFacet.outOfStock),
    unreadMessages,
    recentOrders: recentOrders || [],
    ordersByStatus: statusMap,
    lowStockProducts: productsFacet.lowStockProducts || [],
  };
}

type DashboardStats = Awaited<ReturnType<typeof getDashboardStats>>;

/**
 * The dashboard summary also feeds the menu badges of every staff role. Each role only gets the
 * parts for pages it can open: no sales totals or customer names for catalog/marketing staff.
 */
export function dashboardStatsFor(stats: DashboardStats, role: string | undefined | null): DashboardStats {
  const can = (...perms: Permission[]) => hasPermission(role, 'dashboard') || perms.some((p) => hasPermission(role, p));
  const orders = can('orders:read');
  const products = can('products:read', 'inventory:write');
  return {
    ...stats,
    todayOrders: orders ? stats.todayOrders : 0,
    todayOrderValue: orders ? stats.todayOrderValue : 0,
    orderCount: orders ? stats.orderCount : 0,
    pendingOrders: orders ? stats.pendingOrders : 0,
    attentionOrders: orders ? stats.attentionOrders : 0,
    recentOrders: orders ? stats.recentOrders : [],
    ordersByStatus: orders ? stats.ordersByStatus : {},
    customerCount: can('customers:read') ? stats.customerCount : 0,
    productCount: products ? stats.productCount : 0,
    activeProducts: products ? stats.activeProducts : 0,
    lowStock: products ? stats.lowStock : 0,
    outOfStock: products ? stats.outOfStock : 0,
    lowStockProducts: products ? stats.lowStockProducts : [],
    unreadMessages: can('messages') ? stats.unreadMessages : 0,
  };
}

/** Deletes a customer account (a reason is required; kept in Team history with who it was). Their orders stay. */
export async function deleteCustomer(id: string, reasonInput?: unknown) {
  const reason = deleteReason(reasonInput);
  const user = await User.findOne({ _id: id, role: 'customer' });
  if (!user) throw new ApiError(404, 'Customer not found');

  await Promise.all([
    Wishlist.deleteMany({ user: user._id }),
    Notification.deleteMany({ user: user._id }),
    Review.deleteMany({ user: user._id }),
    User.deleteOne({ _id: user._id, role: 'customer' }),
  ]);

  invalidateDashboardCache();
  const company = user.business?.companyName ? ` (${user.business.companyName})` : '';
  const contact = [user.phone, /\.invalid$/i.test(user.email || '') ? '' : user.email].filter(Boolean).join(', ');
  const snapshot = {
    type: 'customer',
    name: user.name,
    email: /\.invalid$/i.test(user.email || '') ? '' : user.email,
    phone: user.phone || '',
    customerType: user.customerType,
    company: user.business?.companyName || '',
    registeredAt: user.createdAt,
    orders: await Order.countDocuments({ user: user._id }),
  };
  return { reason, snapshot, detail: `${user.name}${company}${contact ? ` — ${contact}` : ''}`.slice(0, 300) };
}

export async function listUsers(
  page = 1,
  limit = 20,
  q?: string,
  role?: 'staff' | StaffRole | 'all'
) {
  const filter: Record<string, unknown> = { isGuest: { $ne: true } };
  if (role === 'staff') {
    filter.role = { $in: [...STAFF_ROLES] };
  } else if (role && role !== 'all') {
    filter.role = role;
  }
  if (q?.trim()) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ role: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function createStaffUser(input: {
  name?: string;
  email: string;
  password: string;
  role: StaffRole;
}) {
  const email = input.email.trim().toLowerCase();
  const role = input.role;
  if (isBlockedPassword(input.password)) throw new ApiError(400, BLOCKED_PASSWORD_MESSAGE);
  if (!isStaffRole(role) || role === 'admin') {
    throw new ApiError(400, 'Owner role cannot be assigned — choose a staff role');
  }

  const existing = await User.findOne({ email }).select('+password +refreshToken');
  if (existing && !existing.isGuest) {
    if (isStaffRole(existing.role)) throw new ApiError(409, 'This email is already a staff member');
    // A customer account (or staff that was removed): the owner can give it the role instead
    throw new ApiError(
      409,
      'This email already has a customer account (for example staff you removed). Give that account the role instead.',
      undefined,
      'EXISTING_ACCOUNT'
    );
  }

  const name =
    input.name?.trim() ||
    email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ||
    'User';

  // The email check needs a working email sender; without one the account would be locked out
  // for good, so the owner's word is taken (they can also mark it verified later in Roles)
  const askToVerify = isProd && isEmailConfigured();

  let user = existing;
  if (user) {
    user.name = name;
    user.password = input.password;
    user.role = role;
    if (!user.mfaEnabled) user.mfaGraceUntil = newMfaGraceUntil();
    user.isGuest = false;
    user.isActive = true;
    user.emailVerified = !askToVerify;
    user.refreshToken = undefined;
    await user.save();
  } else {
    user = await User.create({
      name,
      email,
      password: input.password,
      role,
      mfaGraceUntil: newMfaGraceUntil(),
      isGuest: false,
      isActive: true,
      emailVerified: !askToVerify,
    });
  }

  let verificationSent = false;
  if (askToVerify) {
    try {
      await sendVerificationEmail(user);
      verificationSent = true;
    } catch (err) {
      // The account exists; the owner can resend the email or mark it verified in Roles
      console.warn('Staff verification email failed:', (err as Error)?.message);
    }
  }
  // Fresh copy without the password hash and tokens (select:false fields)
  const fresh = await User.findById(user._id);
  return { user: fresh, verificationSent };
}

/**
 * Owner, Roles page: a new password for a staff member (they cannot change it themselves). Signs
 * them out everywhere; they use the new password from now on.
 */
export async function setStaffPassword(targetId: string, password: string) {
  if (!mongoose.isValidObjectId(targetId)) throw new ApiError(404, 'User not found');
  const user = await User.findById(targetId);
  if (!user || !isStaffRole(user.role)) throw new ApiError(404, 'Staff member not found');
  if (user.role === 'admin') throw new ApiError(400, 'Change the owner password in Admin → Security');
  if (isBlockedPassword(password)) throw new ApiError(400, BLOCKED_PASSWORD_MESSAGE);
  user.password = password;
  user.passwordChangedAt = new Date();
  user.refreshToken = undefined;
  user.failedLoginAttempts = 0;
  user.lockedUntil = undefined;
  await user.save();
  return User.findById(user._id);
}

/**
 * Owner, Roles page: a staff member who cannot find the verification email. "resend" sends a new
 * link; "mark" confirms the address on the owner's word (the owner created the account).
 */
export async function verifyStaffEmail(targetId: string, action: 'resend' | 'mark') {
  if (!mongoose.isValidObjectId(targetId)) throw new ApiError(404, 'User not found');
  const user = await User.findById(targetId);
  if (!user || !isStaffRole(user.role)) throw new ApiError(404, 'Staff member not found');
  if (user.emailVerified !== false) return { user, verificationSent: false };
  if (action === 'mark') {
    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return { user, verificationSent: false };
  }
  if (!isEmailConfigured()) {
    throw new ApiError(400, 'Emails are not set up on this site — use "Mark as verified" instead');
  }
  await sendVerificationEmail(user);
  return { user, verificationSent: true };
}

export async function setUserRole(
  targetId: string,
  nextRole: StaffRole | 'customer',
  actorId: string
) {
  if (nextRole === 'admin') {
    throw new ApiError(400, 'Owner role cannot be assigned');
  }
  if (nextRole !== 'customer' && !isStaffRole(nextRole)) {
    throw new ApiError(400, 'Invalid role');
  }

  const target = await User.findById(targetId);
  if (!target) throw new ApiError(404, 'User not found');
  if (target.isGuest) throw new ApiError(400, 'Guest accounts cannot be given a role');

  if (target.role === 'admin') {
    throw new ApiError(400, 'Owner account cannot be changed or removed');
  }

  if (target.role === nextRole) return target;

  if (target._id.toString() === actorId && nextRole === 'customer') {
    throw new ApiError(400, 'You cannot remove your own staff access');
  }

  const wasStaff = isStaffRole(target.role);
  target.role = nextRole;
  if (isStaffRole(nextRole)) {
    target.isGuest = false;
    target.isActive = true;
    // A newly promoted person gets their own 7 days to turn on 2-step
    if (!wasStaff && !target.mfaEnabled) target.mfaGraceUntil = newMfaGraceUntil();
  }
  target.refreshToken = undefined;
  await target.save();

  return target;
}

export async function listMessages(page = 1, limit = 20, status?: string) {
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    ContactMessage.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function updateMessageStatus(id: string, status: 'new' | 'read' | 'archived') {
  return ContactMessage.findByIdAndUpdate(id, { status }, { new: true });
}

export async function listSubscribers() {
  return NewsletterSubscriber.find({ isActive: true }).sort({ createdAt: -1 }).limit(200);
}
