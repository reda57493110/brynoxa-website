import { Router } from 'express';
import * as customer from '../controllers/customer.controller';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validate } from '../middleware/validate';
import rateLimit from 'express-rate-limit';
import {
  refundSchema,
  returnRefundSchema,
  updateCustomerSchema,
  wholesaleReviewSchema,
  supplierSchema,
  businessApplicationSchema,
  promoteBusinessSchema,
  supplierUpdateSchema,
} from '../validators/schemas';

const router = Router();

// Admin → Business: companies that buy from the shop, and suppliers the shop buys from
router.get('/admin/business/customers', requireAuth, requirePermission('customers:read'), customer.businessCustomers);
router.post('/admin/business/customers/:id/promote', requireAuth, requirePermission('customers:write'), validate(promoteBusinessSchema), customer.promoteBusiness);
router.get('/admin/business/suppliers', requireAuth, requirePermission('inventory:write'), customer.suppliers);
router.get('/admin/business/supplier', requireAuth, requirePermission('inventory:write'), customer.supplierDetail);
router.post('/admin/business/suppliers', requireAuth, requirePermission('inventory:write'), validate(supplierSchema), customer.createSupplier);
router.patch('/admin/business/suppliers/:id', requireAuth, requirePermission('inventory:write'), validate(supplierUpdateSchema), customer.updateSupplier);
router.delete('/admin/business/suppliers/:id', requireAuth, requirePermission('inventory:write'), customer.deleteSupplier);

// Admin customer management (literal paths before /:id)
router.get('/admin/customers', requireAuth, requirePermission('customers:read'), customer.list);
router.get('/admin/customers/summary', requireAuth, requirePermission('customers:read'), customer.summary);
// The whole customer list (names, phones, addresses): the owner only (law 09-08: no more than needed)
router.get('/admin/customers/export', requireAuth, requirePermission('users:manage'), customer.exportCsv);
router.get('/admin/customers/:id', requireAuth, requirePermission('customers:read'), customer.profile);
router.patch(
  '/admin/customers/:id',
  requireAuth,
  requirePermission('customers:write'),
  validate(updateCustomerSchema),
  customer.update
);
// A one-time link to choose a new password, for the owner to send on WhatsApp
router.post('/admin/customers/:id/password-link', requireAuth, requirePermission('customers:write'), customer.passwordLink);
router.post(
  '/admin/customers/:id/wholesale',
  requireAuth,
  requirePermission('customers:write'),
  validate(wholesaleReviewSchema),
  customer.review
);
router.post(
  '/admin/orders/:id/return-refund',
  requireAuth,
  requirePermission('orders:write'),
  validate(returnRefundSchema),
  customer.returnRefund
);
router.post(
  '/admin/orders/:id/refunds',
  requireAuth,
  requirePermission('orders:write'),
  validate(refundSchema),
  customer.refund
);

// Customer wholesale account
router.get('/wholesale/me', requireAuth, customer.myWholesale);
// A customer asks for a business account (few tries: it writes on their account)
const applyLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many tries, wait a little' } });
router.post('/wholesale/apply', requireAuth, applyLimiter, validate(businessApplicationSchema), customer.applyBusiness);
router.get('/wholesale/pricing', requireAuth, customer.myPricing);

export default router;
