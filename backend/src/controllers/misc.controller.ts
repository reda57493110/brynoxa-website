import { Request, Response } from 'express';
import { AuthRequest } from '../types/express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess, sendPaginated } from '../utils/ApiResponse';
import * as wishlistService from '../services/wishlist.service';
import * as notificationService from '../services/notification.service';
import * as couponService from '../services/coupon.service';
import * as adminService from '../services/admin.service';
import { SALES_RANGES, analyticsReport, salesAnalytics as buildSalesAnalytics, type SalesRange } from '../services/dashboard.service';
import { hasPermission } from '../permissions';
import {
  getSettings,
  sanitizeEmailMessages,
  sanitizeEmailNotifications,
  sanitizePageHeroProducts,
  sanitizeHomeDeals,
  sanitizeHomeRows,
  sanitizeCategoryHeroes,
  sanitizeDepositMethods,
  sanitizeSegmentSettings,
  sanitizeInventoryStatuses,
  sanitizeLocations,
  sanitizeSiteContact,
  sanitizeTracking,
  sanitizeBranding,
  publicSettings,
  Settings,
} from '../models/Settings';
import { sanitizeWholesaleTiers } from '../utils/wholesale';
import { sendTestEmail } from '../services/emailTest.service';
import { listSentEmails, sendManualEmail } from '../services/manualEmail.service';
import { ContactMessage, NewsletterSubscriber } from '../models/Contact';
import { User } from '../models/User';
import * as pushService from '../services/push.service';
import { param } from '../utils/params';
import { getUserAgent } from '../utils/requestMeta';
import { stampPaymentDetailsChange, touchesPaymentDetails } from '../utils/paymentDetailsAudit';

export const getWishlist = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await wishlistService.getWishlist(req.user!.userId);
  sendSuccess(res, wishlist);
});

export const addWishlist = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await wishlistService.addToWishlist(req.user!.userId, req.body.productId);
  sendSuccess(res, wishlist, 'Added to wishlist');
});

export const removeWishlist = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await wishlistService.removeFromWishlist(req.user!.userId, param(req, 'productId'));
  sendSuccess(res, wishlist, 'Removed from wishlist');
});

export const syncWishlist = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await wishlistService.syncWishlist(req.user!.userId, req.body.productIds || []);
  sendSuccess(res, wishlist, 'Wishlist synced');
});

export const getNotifications = asyncHandler(async (req: Request, res: Response) => {
  const items = await notificationService.listNotifications(req.user!.userId);
  const unread = await notificationService.unreadCount(req.user!.userId);
  sendSuccess(res, { items, unread });
});

export const readNotification = asyncHandler(async (req: Request, res: Response) => {
  const item = await notificationService.markRead(req.user!.userId, param(req, 'id'));
  sendSuccess(res, item);
});

export const readAllNotifications = asyncHandler(async (req: Request, res: Response) => {
  const items = await notificationService.markAllRead(req.user!.userId);
  sendSuccess(res, items);
});

export const listCoupons = asyncHandler(async (_req: Request, res: Response) => {
  const items = await couponService.listCoupons();
  sendSuccess(res, items);
});

export const createCoupon = asyncHandler(async (req: Request, res: Response) => {
  const item = await couponService.createCoupon(req.body);
  sendSuccess(res, item, 'Coupon created', 201);
});

export const updateCoupon = asyncHandler(async (req: Request, res: Response) => {
  const item = await couponService.updateCoupon(param(req, 'id'), req.body);
  sendSuccess(res, item, 'Coupon updated');
});

export const deleteCoupon = asyncHandler(async (req: Request, res: Response) => {
  await couponService.deleteCoupon(param(req, 'id'));
  sendSuccess(res, null, 'Coupon deleted');
});

export const dashboard = asyncHandler(async (req: Request, res: Response) => {
  const stats = await adminService.getDashboardStats();
  sendSuccess(res, adminService.dashboardStatsFor(stats, (req as AuthRequest).user?.role));
});

/** Sales analytics for the dashboard (revenue, orders, comparison, best sellers). Profit needs "reports". */
export const salesAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const raw = Number(req.query.days);
  const range = (SALES_RANGES as readonly number[]).includes(raw) ? (raw as SalesRange) : 14;
  const role = (req as AuthRequest).user?.role;
  sendSuccess(res, await buildSalesAnalytics(range, hasPermission(role, 'reports')));
});

/** Admin → Analytics: sales plus breakdowns for the chosen period. */
export const analytics = asyncHandler(async (req: Request, res: Response) => {
  const raw = Number(req.query.days);
  const range = (SALES_RANGES as readonly number[]).includes(raw) ? (raw as SalesRange) : 30;
  const role = (req as AuthRequest).user?.role;
  sendSuccess(res, await analyticsReport(range, hasPermission(role, 'reports')));
});

export const deleteCustomer = asyncHandler(async (req: Request, res: Response) => {
  const { noteStaffAction } = await import('../utils/deleteReason');
  noteStaffAction(req, await adminService.deleteCustomer(param(req, 'id'), req.body?.reason));
  sendSuccess(res, null, 'Customer deleted');
});

export const users = asyncHandler(async (req: Request, res: Response) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  const roleRaw = typeof req.query.role === 'string' ? req.query.role : 'staff';
  const role =
    roleRaw === 'staff' ||
    roleRaw === 'all' ||
    roleRaw === 'admin' ||
    roleRaw === 'orders' ||
    roleRaw === 'catalog' ||
    roleRaw === 'support' ||
    roleRaw === 'marketing'
      ? roleRaw
      : 'staff';
  const result = await adminService.listUsers(page, limit, q, role);
  sendPaginated(res, result.items, {
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const { user, verificationSent } = await adminService.createStaffUser({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    role: req.body.role,
  });
  sendSuccess(res, { ...user!.toJSON(), verificationSent }, 'User created', 201);
});

/** Owner: a new password for a staff member. */
export const setStaffPassword = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.setStaffPassword(param(req, 'id'), req.body.password);
  sendSuccess(res, user, 'Password changed');
});

/** Owner: resend the verification email of a staff member, or mark the address verified. */
export const verifyStaffEmail = asyncHandler(async (req: Request, res: Response) => {
  const action = req.body?.action === 'mark' ? 'mark' : 'resend';
  const { user, verificationSent } = await adminService.verifyStaffEmail(param(req, 'id'), action);
  sendSuccess(res, { ...user.toJSON(), verificationSent }, action === 'mark' ? 'Email marked as verified' : 'Verification email sent');
});

export const setUserRole = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.setUserRole(
    param(req, 'id'),
    req.body.role,
    req.user!.userId
  );
  sendSuccess(res, user, 'Role updated');
});

export const listMessages = asyncHandler(async (req: Request, res: Response) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const result = await adminService.listMessages(page, limit, status);
  sendPaginated(res, result.items, {
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const updateMessage = asyncHandler(async (req: Request, res: Response) => {
  const item = await adminService.updateMessageStatus(
    param(req, 'id'),
    req.body.status as 'new' | 'read' | 'archived'
  );
  sendSuccess(res, item, 'Message updated');
});

export const listSubscribers = asyncHandler(async (_req: Request, res: Response) => {
  const items = await adminService.listSubscribers();
  sendSuccess(res, items);
});

export const getStoreSettings = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, publicSettings(await getSettings()));
});

/** Full settings (incl. private fields) for the admin Settings page. */
export const getAdminSettings = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, await getSettings());
});

/** Admin → Settings → General: database size and photos stored in it. */
export const getStorage = asyncHandler(async (_req: Request, res: Response) => {
  const { storageStats } = await import('../services/storage.service');
  sendSuccess(res, await storageStats());
});

/** Admin → Settings → Storage: the MongoDB plan size (MB). */
export const setStorageLimit = asyncHandler(async (req: Request, res: Response) => {
  const { setStorageLimit: save } = await import('../services/storage.service');
  sendSuccess(res, await save(req.body.limitMb), 'Plan size saved');
});

export const sendEmailTest = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await sendTestEmail(req.user!.userId, req.body.type);
  sendSuccess(res, result, `Test email sent to ${result.sentTo}`);
});

export const updateStoreSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await getSettings();
  const body = { ...req.body } as Record<string, unknown>;
  // Courier prices are saved from Admin → Profit only; the change stamp is set by the server
  delete body.courierCosts;
  delete body.paymentDetailsChangedAt;
  delete body.paymentDetailsChangedBy;
  if (touchesPaymentDetails(body)) await stampPaymentDetailsChange(settings, (req as AuthRequest).user?.userId);
  if (Array.isArray(body.shippingByCity)) {
    body.shippingByCity = sanitizeShippingByCity(body.shippingByCity);
  }
  if (body.pageHeroProducts !== undefined) {
    body.pageHeroProducts = sanitizePageHeroProducts(body.pageHeroProducts, settings.pageHeroProducts);
  }
  if (body.depositMethods !== undefined) {
    body.depositMethods = sanitizeDepositMethods(body.depositMethods);
  }
  if (body.homeDeals !== undefined) {
    body.homeDeals = sanitizeHomeDeals(body.homeDeals);
  }
  if (body.homeRows !== undefined) {
    body.homeRows = sanitizeHomeRows(body.homeRows, settings.homeRows);
  }
  if (body.categoryHeroes !== undefined) {
    body.categoryHeroes = sanitizeCategoryHeroes(body.categoryHeroes, settings.categoryHeroes);
  }
  if (body.emailNotifications !== undefined) {
    body.emailNotifications = sanitizeEmailNotifications(body.emailNotifications, settings.emailNotifications);
  }
  if (body.inventoryStatuses !== undefined) {
    body.inventoryStatuses = sanitizeInventoryStatuses(body.inventoryStatuses);
  }
  if (body.inventoryLocations !== undefined) {
    body.inventoryLocations = sanitizeLocations(body.inventoryLocations);
  }
  if (body.wholesaleTiers !== undefined) {
    body.wholesaleTiers = sanitizeWholesaleTiers(body.wholesaleTiers);
  }
  if (body.customerSegments !== undefined) {
    body.customerSegments = sanitizeSegmentSettings(body.customerSegments, settings.customerSegments);
  }
  if (body.emailMessages !== undefined) {
    body.emailMessages = sanitizeEmailMessages(body.emailMessages, settings.emailMessages);
  }
  if (body.branding !== undefined) {
    body.branding = sanitizeBranding(body.branding, settings.branding);
  }
  if (body.tracking !== undefined) {
    body.tracking = sanitizeTracking(body.tracking, settings.tracking);
  }
  if (body.siteContact !== undefined) {
    body.siteContact = sanitizeSiteContact(body.siteContact, settings.siteContact);
  }
  Object.assign(settings, body);
  await settings.save();
  // Staff without the Settings permission (catalog) only get back the shop's public settings
  const canSeeAll = hasPermission((req as AuthRequest).user?.role ?? '', 'settings');
  sendSuccess(res, canSeeAll ? settings : publicSettings(settings), 'Settings updated');
});

function sanitizeShippingByCity(rows: unknown): { city: string; rate: number }[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: { city: string; rate: number }[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const city = String((row as { city?: unknown }).city || '').trim();
    const rate = Number((row as { rate?: unknown }).rate);
    if (city.length < 2 || !Number.isFinite(rate) || rate < 0) continue;
    const key = city.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ city, rate });
  }
  return out.slice(0, 200);
}

export const submitContact = asyncHandler(async (req: Request, res: Response) => {
  const doc = await ContactMessage.create(req.body);
  sendSuccess(res, { id: doc._id }, 'Message received', 201);
});

export const subscribeNewsletter = asyncHandler(async (req: Request, res: Response) => {
  const email = String(req.body.email).toLowerCase();
  const existing = await NewsletterSubscriber.findOne({ email });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      await existing.save();
    }
    // Same answer as a new sign-up: nobody can check who is subscribed
    sendSuccess(res, { email }, 'Subscribed', 201);
    return;
  }
  await NewsletterSubscriber.create({ email });
  sendSuccess(res, { email }, 'Subscribed', 201);
});

export const pushPublicKey = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, { publicKey: pushService.getPushPublicKey() });
});

export const pushSubscribe = asyncHandler(async (req: Request, res: Response) => {
  await pushService.saveSubscription({
    subscription: req.body.subscription,
    locale: req.body.locale,
    userId: req.user?.userId,
    userAgent: getUserAgent(req),
    order: req.body.order,
  });
  sendSuccess(res, null, 'Subscribed', 201);
});

export const pushUnsubscribe = asyncHandler(async (req: Request, res: Response) => {
  await pushService.removeSubscription(req.body.endpoint);
  sendSuccess(res, null, 'Unsubscribed');
});

export const pushClick = asyncHandler(async (req: Request, res: Response) => {
  await pushService.recordClick(req.body.campaignId);
  sendSuccess(res, null, 'Recorded');
});

export const adminPushOverview = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await pushService.getPushOverview(req.user!.userId));
});

export const adminPushTest = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await pushService.sendTestPush(req.body, req.user!.userId), 'Test sent');
});

export const adminPushSend = asyncHandler(async (req: Request, res: Response) => {
  const sender = await User.findById(req.user!.userId).select('name').lean();
  const campaign = await pushService.sendPushCampaign(req.body, {
    id: req.user!.userId,
    name: sender?.name,
  });
  sendSuccess(res, campaign, 'Notification sent', 201);
});

void Settings;

/** Admin → Inbox → Newsletter */
export const newsletterOverview = asyncHandler(async (_req: Request, res: Response) => {
  const nl = await import('../services/newsletter.service');
  sendSuccess(res, await nl.newsletterOverview());
});

export const newsletterPreview = asyncHandler(async (req: Request, res: Response) => {
  const nl = await import('../services/newsletter.service');
  sendSuccess(res, await nl.previewNewsletter(req.body));
});

export const newsletterTest = asyncHandler(async (req: AuthRequest, res: Response) => {
  const nl = await import('../services/newsletter.service');
  const result = await nl.sendNewsletterTest(req.body, req.user!.userId);
  sendSuccess(res, result, `Test sent to ${result.sentTo}`);
});

export const newsletterSend = asyncHandler(async (req: AuthRequest, res: Response) => {
  const nl = await import('../services/newsletter.service');
  sendSuccess(res, await nl.sendNewsletter(req.body, req.user!.userId), 'Newsletter sent');
});

export const newsletterContinue = asyncHandler(async (req: Request, res: Response) => {
  const nl = await import('../services/newsletter.service');
  sendSuccess(res, await nl.continueNewsletter(param(req, 'id')), 'Newsletter sent');
});

/** Unsubscribe link of a newsletter email (the page, or one click from Gmail / Outlook) */
export const newsletterUnsubscribe = asyncHandler(async (req: Request, res: Response) => {
  const nl = await import('../services/newsletter.service');
  const id = req.body?.id ?? req.query.id;
  const t = req.body?.t ?? req.query.t;
  if (!(await nl.unsubscribe(id, t))) {
    res.status(400).json({ success: false, message: 'This unsubscribe link is not valid' });
    return;
  }
  sendSuccess(res, { unsubscribed: true }, 'Unsubscribed');
});

export const sendCustomerEmail = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await sendManualEmail({ ...req.body, sentBy: req.user!.userId });
  sendSuccess(res, result, `Email sent to ${result.sentTo}`);
});

export const sentEmails = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const result = await listSentEmails(page, limit, req.query.to ? String(req.query.to) : undefined);
  sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
});

/** Admin → Roles: what each staff member did (owner only). */
export const teamActivity = asyncHandler(async (req: Request, res: Response) => {
  const activity = await import('../services/staffActivity.service');
  sendSuccess(res, await activity.teamActivity(activity.periodDays(req.query.days)));
});

/** Admin → Security → Empty the test data: what each group holds now */
export const resetDataPreview = asyncHandler(async (_req: Request, res: Response) => {
  const reset = await import('../services/resetData.service');
  sendSuccess(res, await reset.resetPreview());
});

/** Admin → Security → Empty the test data (owner, password, the word EMPTY) */
export const resetData = asyncHandler(async (req: Request, res: Response) => {
  const reset = await import('../services/resetData.service');
  const result = await reset.resetTestData({ ownerId: String((req as AuthRequest).user?.userId || ''), ...req.body });
  sendSuccess(res, result, 'Test data emptied');
});

export const teamHistory = asyncHandler(async (req: Request, res: Response) => {
  const activity = await import('../services/staffActivity.service');
  const staff = typeof req.query.staff === 'string' && req.query.staff ? req.query.staff : undefined;
  sendSuccess(res, await activity.teamHistory(activity.periodDays(req.query.days), staff));
});

export const staffActivity = asyncHandler(async (req: Request, res: Response) => {
  const activity = await import('../services/staffActivity.service');
  sendSuccess(res, await activity.staffActivity(String(req.params.id), activity.periodDays(req.query.days)));
});

/** Admin → Catalog → Photos */
export const photoLibrary = asyncHandler(async (_req: Request, res: Response) => {
  const photos = await import('../services/photoLibrary.service');
  sendSuccess(res, await photos.photoLibrary());
});
