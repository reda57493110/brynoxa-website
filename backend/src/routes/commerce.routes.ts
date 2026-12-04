import { Router } from 'express';
import * as order from '../controllers/order.controller';
import * as misc from '../controllers/misc.controller';
import * as profit from '../controllers/profit.controller';
import { validate } from '../middleware/validate';
import { requireAuth, requirePermission, optionalAuth, refuseExpiredSession, onlyStorefrontUnlessSettings } from '../middleware/auth';
import { orderLimiter, couponLimiter } from '../middleware/rateLimit';
import {
  createOrderSchema,
  manualOrderSchema,
  updateOrderItemsSchema,
  updateOrderStatusSchema,
  orderDepositSchema,
  depositPaymentSchema,
  depositProofSchema,
  depositMethodsSchema,
  orderContactSchema,
  validateCouponSchema,
  guestOrderReceiptSchema,
  trackOrderSchema,
  couponSchema,
  settingsUpdateSchema,
  storageLimitSchema,
  emailTestSchema,
  manualEmailSchema,
  contactSchema,
  newsletterSchema,
  newsletterDraftSchema,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
  pushClickSchema,
  pushSendSchema,
  setUserRoleSchema,
  createStaffUserSchema,
  staffPasswordSchema,
  forUpdate,
  wishlistSyncSchema,
  resetDataSchema,
  deleteWithReasonSchema,
} from '../validators/schemas';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many messages, try again later' },
});

const router = Router();

router.post('/orders', optionalAuth, orderLimiter, validate(createOrderSchema), refuseExpiredSession, order.createOrder);
router.post('/orders/track', orderLimiter, validate(trackOrderSchema), order.trackGuestOrder);
router.get('/orders', requireAuth, order.myOrders);
router.post(
  '/orders/:orderNumber/receipt',
  orderLimiter,
  validate(guestOrderReceiptSchema),
  order.guestOrderReceipt
);
router.post('/orders/:orderNumber/cancel', requireAuth, order.cancelMyOrder);
router.patch(
  '/orders/:orderNumber/items',
  requireAuth,
  validate(updateOrderItemsSchema),
  order.updateMyOrderItems
);
router.post(
  '/orders/:orderNumber/deposit-payment',
  requireAuth,
  orderLimiter,
  validate(depositPaymentSchema),
  order.reportMyDepositPayment
);
router.get('/orders/:orderNumber/deposit-proofs/:proofId', requireAuth, order.myDepositProofImage);
router.get('/orders/:orderNumber', requireAuth, order.myOrder);
router.post('/coupons/validate', couponLimiter, optionalAuth, validate(validateCouponSchema), order.validateCoupon);

router.get('/admin/orders', requireAuth, requirePermission('orders:read'), order.adminOrders);
router.post('/admin/orders', requireAuth, requirePermission('orders:write'), validate(manualOrderSchema), order.createManualOrder);
router.get('/admin/orders/:id', requireAuth, requirePermission('orders:read'), order.adminOrder);
router.patch(
  '/admin/orders/:id/status',
  requireAuth,
  requirePermission('orders:write'),
  validate(updateOrderStatusSchema),
  order.updateOrderStatus
);
router.post(
  '/admin/orders/:id/contacts',
  requireAuth,
  requirePermission('orders:write'),
  validate(orderContactSchema),
  order.logOrderContact
);
router.get('/admin/deposit-methods', requireAuth, requirePermission('orders:read'), order.getDepositMethods);
// Changing where customers send money is owner-only (settings); order staff can only read them
router.put(
  '/admin/deposit-methods',
  requireAuth,
  requirePermission('settings'),
  validate(depositMethodsSchema),
  order.saveDepositMethods
);
router.patch(
  '/admin/orders/:id/deposit',
  requireAuth,
  requirePermission('orders:write'),
  validate(orderDepositSchema),
  order.setOrderDeposit
);
router.get(
  '/admin/orders/:id/deposit-receipt',
  requireAuth,
  requirePermission('orders:read'),
  order.depositReceipt
);
router.post(
  '/admin/orders/:id/deposit-proofs',
  requireAuth,
  requirePermission('orders:write'),
  validate(depositProofSchema),
  order.addDepositProof
);
router.get(
  '/admin/orders/:id/deposit-proofs/:proofId',
  requireAuth,
  requirePermission('orders:read'),
  order.depositProofImage
);
router.delete(
  '/admin/orders/:id/deposit-proofs/:proofId',
  requireAuth,
  requirePermission('orders:write'),
  order.removeDepositProof
);
router.delete(
  '/admin/orders/:id',
  requireAuth,
  requirePermission('orders:write'),
  validate(deleteWithReasonSchema),
  order.deleteOrder
);

// Reviews were removed from the shop: no review routes (old reviews stay in the database)

router.get('/wishlist', requireAuth, misc.getWishlist);
router.post(
  '/wishlist',
  requireAuth,
  validate(z.object({ productId: z.string().min(1) })),
  misc.addWishlist
);
router.delete('/wishlist/:productId', requireAuth, misc.removeWishlist);
router.post(
  '/wishlist/sync',
  requireAuth,
  validate(wishlistSyncSchema),
  misc.syncWishlist
);

router.get('/notifications', requireAuth, misc.getNotifications);
router.patch('/notifications/:id/read', requireAuth, misc.readNotification);
router.post('/notifications/read-all', requireAuth, misc.readAllNotifications);

router.get('/admin/coupons', requireAuth, requirePermission('coupons'), misc.listCoupons);
router.post(
  '/admin/coupons',
  requireAuth,
  requirePermission('coupons'),
  validate(couponSchema),
  misc.createCoupon
);
router.patch(
  '/admin/coupons/:id',
  requireAuth,
  requirePermission('coupons'),
  validate(forUpdate(couponSchema)),
  misc.updateCoupon
);
router.delete('/admin/coupons/:id', requireAuth, requirePermission('coupons'), misc.deleteCoupon);

router.get(
  '/admin/dashboard',
  requireAuth,
  requirePermission(
    'dashboard',
    'orders:read',
    'inventory:write',
    'messages',
    'coupons'
  ),
  misc.dashboard
);
router.get('/admin/dashboard/sales', requireAuth, requirePermission('dashboard'), misc.salesAnalytics);
router.get('/admin/analytics', requireAuth, requirePermission('dashboard'), misc.analytics);
// Admin → Profit: costs and what the shop really earned (owner / admin)
router.get('/admin/profit', requireAuth, requirePermission('reports'), profit.report);
router.get('/admin/profit/products', requireAuth, requirePermission('reports'), profit.costSheet);
router.get('/admin/profit/summary', requireAuth, requirePermission('reports'), profit.summary);
router.patch('/admin/profit/orders/:id', requireAuth, requirePermission('reports'), profit.orderCosts);
router.put('/admin/profit/courier', requireAuth, requirePermission('reports'), profit.courierCosts);
router.patch('/admin/profit/products/:id', requireAuth, requirePermission('reports'), profit.productCost);
router.post('/admin/profit/expenses', requireAuth, requirePermission('reports'), profit.addExpense);
router.delete('/admin/profit/expenses/:id', requireAuth, requirePermission('reports'), profit.deleteExpense);
router.delete(
  '/admin/customers/:id',
  requireAuth,
  requirePermission('customers:write'),
  validate(deleteWithReasonSchema),
  misc.deleteCustomer
);
router.get('/admin/users', requireAuth, requirePermission('users:manage'), misc.users);
router.get('/admin/team-activity', requireAuth, requirePermission('users:manage'), misc.teamActivity);
router.get('/admin/team-history', requireAuth, requirePermission('users:manage'), misc.teamHistory);
// Empty the test data: owner only (checked again in the service), password asked, few tries
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many tries, wait a few minutes' } });
router.get('/admin/reset-data', requireAuth, requirePermission('users:manage'), misc.resetDataPreview);
router.post('/admin/reset-data', requireAuth, requirePermission('users:manage'), resetLimiter, validate(resetDataSchema), misc.resetData);
router.get('/admin/team-activity/:id', requireAuth, requirePermission('users:manage'), misc.staffActivity);
router.post(
  '/admin/users',
  requireAuth,
  requirePermission('users:manage'),
  validate(createStaffUserSchema),
  misc.createUser
);
router.post(
  '/admin/users/:id/password',
  requireAuth,
  requirePermission('users:manage'),
  validate(staffPasswordSchema),
  misc.setStaffPassword
);
router.post(
  '/admin/users/:id/verify-email',
  requireAuth,
  requirePermission('users:manage'),
  misc.verifyStaffEmail
);
router.patch(
  '/admin/users/:id/role',
  requireAuth,
  requirePermission('users:manage'),
  validate(setUserRoleSchema),
  misc.setUserRole
);
router.get('/admin/messages', requireAuth, requirePermission('messages'), misc.listMessages);
router.patch('/admin/messages/:id', requireAuth, requirePermission('messages'), misc.updateMessage);
router.get('/admin/subscribers', requireAuth, requirePermission('messages'), misc.listSubscribers);
// Newsletter: write, preview, test to yourself, send to the subscribers (groups of 100)
const newsletterLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many tries, wait a little' } });
router.get('/admin/newsletter', requireAuth, requirePermission('messages'), misc.newsletterOverview);
router.post('/admin/newsletter/preview', requireAuth, requirePermission('messages'), validate(newsletterDraftSchema), misc.newsletterPreview);
router.post('/admin/newsletter/test', requireAuth, requirePermission('messages'), newsletterLimiter, validate(newsletterDraftSchema), misc.newsletterTest);
router.post('/admin/newsletter/send', requireAuth, requirePermission('messages'), newsletterLimiter, validate(newsletterDraftSchema), misc.newsletterSend);
router.post('/admin/newsletter/:id/continue', requireAuth, requirePermission('messages'), newsletterLimiter, misc.newsletterContinue);

router.get('/settings', misc.getStoreSettings);
router.get('/admin/settings', requireAuth, requirePermission('settings'), misc.getAdminSettings);
router.get('/admin/storage', requireAuth, requirePermission('settings'), misc.getStorage);
// Admin → Catalog → Photos: every photo, where it is kept and its real size
router.get('/admin/photos', requireAuth, requirePermission('products:read'), misc.photoLibrary);
router.patch('/admin/storage', requireAuth, requirePermission('settings'), validate(storageLimitSchema), misc.setStorageLimit);
router.patch(
  '/settings',
  requireAuth,
  // Catalog staff: only where products show in the shop (onlyStorefrontUnlessSettings)
  requirePermission('settings', 'products:write'),
  onlyStorefrontUnlessSettings,
  validate(settingsUpdateSchema),
  misc.updateStoreSettings
);
router.patch(
  '/admin/settings',
  requireAuth,
  // Catalog staff: only where products show in the shop (onlyStorefrontUnlessSettings)
  requirePermission('settings', 'products:write'),
  onlyStorefrontUnlessSettings,
  validate(settingsUpdateSchema),
  misc.updateStoreSettings
);

router.post(
  '/admin/email-test',
  requireAuth,
  requirePermission('settings'),
  contactLimiter,
  validate(emailTestSchema),
  misc.sendEmailTest
);

router.get('/admin/emails', requireAuth, requirePermission('messages'), misc.sentEmails);
router.post(
  '/admin/emails',
  requireAuth,
  requirePermission('messages'),
  validate(manualEmailSchema),
  misc.sendCustomerEmail
);

router.post('/contact', contactLimiter, validate(contactSchema), misc.submitContact);
router.post('/newsletter', contactLimiter, validate(newsletterSchema), misc.subscribeNewsletter);
// Unsubscribe link in every newsletter email (also called by Gmail / Outlook "Unsubscribe")
router.post('/newsletter/unsubscribe', contactLimiter, misc.newsletterUnsubscribe);

router.get('/push/public-key', misc.pushPublicKey);
router.post(
  '/push/subscribe',
  contactLimiter,
  optionalAuth,
  validate(pushSubscribeSchema),
  misc.pushSubscribe
);
router.post('/push/unsubscribe', contactLimiter, validate(pushUnsubscribeSchema), misc.pushUnsubscribe);
router.post('/push/click', validate(pushClickSchema), misc.pushClick);
router.get('/admin/push', requireAuth, requirePermission('push'), misc.adminPushOverview);
router.post(
  '/admin/push/test',
  requireAuth,
  requirePermission('push'),
  validate(pushSendSchema),
  misc.adminPushTest
);
router.post(
  '/admin/push/send',
  requireAuth,
  requirePermission('push'),
  validate(pushSendSchema),
  misc.adminPushSend
);

export default router;
