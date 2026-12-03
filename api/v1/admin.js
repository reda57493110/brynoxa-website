const path = require('path');
const { paging } = require('../_lib/paging');
const { sendJson, readJsonBody, sendError } = require('../_lib/http');
const { requireStaff } = require('../_lib/auth');
const { parseImageUpload, assertAllowedImage } = require('../_lib/multipart');

const backendNodeModules = path.join(__dirname, '../../backend/node_modules');
if (!module.paths.includes(backendNodeModules)) {
  module.paths.unshift(backendNodeModules);
}

const DASHBOARD_CACHE_MS = 45_000;
let dashboardCache = { at: 0, data: null };
/** Dashboard sales chart and net-profit card, per period: same 45 s copy as the summary above. */
const dashboardParts = new Map();

function resetDashboardCaches() {
  dashboardCache = { at: 0, data: null };
  dashboardParts.clear();
}

/** The cached value for `key`, or computes, keeps and returns it. */
async function cachedPart(key, compute) {
  const hit = dashboardParts.get(key);
  if (hit && Date.now() - hit.at < DASHBOARD_CACHE_MS) return hit.data;
  const data = await compute();
  dashboardParts.set(key, { at: Date.now(), data });
  return data;
}

function parseUrl(url = '') {
  const [pathname, queryString = ''] = url.split('?');
  return {
    pathname,
    query: Object.fromEntries(new URLSearchParams(queryString)),
  };
}

/**
 * Hands a request to the full Express app (same code as local dev). Used for admin routes this
 * fast handler does not implement, so they work on Vercel instead of failing with 405/404.
 * Must run before anything reads the request body.
 */
function delegateToExpress(req, res, route, query) {
  const { getApp } = require('../../backend/dist/app');
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (!key.startsWith('__')) params.set(key, value);
  }
  const qs = params.toString();
  req.url = `/api/v1/admin/${route}${qs ? `?${qs}` : ''}`;
  return new Promise((resolve) => {
    res.on('finish', resolve);
    res.on('close', resolve);
    getApp()(req, res);
  });
}

function paginated(items, page, limit, total) {
  return {
    success: true,
    message: 'Success',
    data: items,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Same validation as the Express routes: unknown fields are dropped (no setting soldCount,
 * ratings, stock counts or coupon usage from a crafted request) and bad values get a clear 400.
 */
function validated(schemaName, body, partial = false) {
  const schemas = require('../../backend/dist/validators/schemas');
  // forUpdate: fields not sent stay as they are (no default written over them)
  const schema = partial ? schemas.forUpdate(schemas[schemaName]) : schemas[schemaName];
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues?.[0];
    const where = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    const err = new Error(`${where}${issue?.message || 'Invalid data'}`);
    err.statusCode = 400;
    throw err;
  }
  return parsed.data;
}

async function handleCategoryMutation(req, res, route) {
  const user = await requireStaff(req, res, ['products:write']);
  if (!user) return;

  const catalog = require('../../backend/dist/services/catalog.service');

  // Adds the suggested sub-categories (Components › RAM, Storage…) missing under the main ones
  if (req.method === 'POST' && route === 'categories/suggested') {
    const result = await catalog.addSuggestedCategories();
    sendJson(res, 200, { success: true, message: 'Suggested sub-categories added', data: result });
    return;
  }

  if (req.method === 'POST' && route === 'categories') {
    const body = validated('categorySchema', await readJsonBody(req));
    const item = await catalog.createCategory(body);
    sendJson(res, 201, { success: true, message: 'Category created', data: item });
    return;
  }

  const match = route.match(/^categories\/([^/]+)$/);
  if (!match) {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  const id = match[1];
  if (req.method === 'PATCH') {
    const body = validated('categorySchema', await readJsonBody(req), true);
    const item = await catalog.updateCategory(id, body);
    sendJson(res, 200, { success: true, message: 'Category updated', data: item });
    return;
  }

  if (req.method === 'DELETE') {
    const { hasPermission } = require('../../backend/dist/permissions');
    await catalog.deleteCategory(id, { canDeleteProducts: hasPermission(user.role, 'products:delete') });
    sendJson(res, 200, { success: true, message: 'Category deleted', data: null });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

async function handleBrandMutation(req, res, route) {
  const user = await requireStaff(req, res, ['products:write']);
  if (!user) return;

  const catalog = require('../../backend/dist/services/catalog.service');

  if (req.method === 'POST' && route === 'brands') {
    const body = validated('brandSchema', await readJsonBody(req));
    const item = await catalog.createBrand(body);
    sendJson(res, 201, { success: true, message: 'Brand created', data: item });
    return;
  }

  const match = route.match(/^brands\/([^/]+)$/);
  if (!match) {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  const id = match[1];
  if (req.method === 'PATCH') {
    const body = validated('brandSchema', await readJsonBody(req), true);
    const item = await catalog.updateBrand(id, body);
    sendJson(res, 200, { success: true, message: 'Brand updated', data: item });
    return;
  }

  if (req.method === 'DELETE') {
    await catalog.deleteBrand(id);
    sendJson(res, 200, { success: true, message: 'Brand deleted', data: null });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

async function handleProductRoutes(req, res, route) {
  const catalog = require('../../backend/dist/services/catalog.service');

  if (req.method === 'POST' && route === 'products') {
    const user = await requireStaff(req, res, ['products:write']);
    if (!user) return;
    const body = validated('productSchema', await readJsonBody(req));
    const item = await catalog.createProduct(body);
    resetDashboardCaches();
    sendJson(res, 201, { success: true, message: 'Product created', data: item });
    return;
  }

  const match = route.match(/^products\/([^/]+)$/);
  if (!match) {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  const id = match[1];

  if (req.method === 'GET') {
    const user = await requireStaff(req, res, ['products:read']);
    if (!user) return;
    const item = await catalog.getProductById(id);
    sendJson(res, 200, { success: true, message: 'Success', data: item });
    return;
  }

  if (req.method === 'PATCH') {
    const user = await requireStaff(req, res, ['products:write']);
    if (!user) return;
    const body = validated('productSchema', await readJsonBody(req), true);
    const item = await catalog.updateProduct(id, body);
    resetDashboardCaches();
    sendJson(res, 200, { success: true, message: 'Product updated', data: item });
    return;
  }

  if (req.method === 'DELETE') {
    const user = await requireStaff(req, res, ['products:delete']);
    if (!user) return;
    const { reason } = validated('deleteWithReasonSchema', await readJsonBody(req));
    const product = await catalog.deleteProduct(id);
    req.__staffNote = { reason, detail: `${product.name}${product.sku ? ` (${product.sku})` : ''}`.slice(0, 300), snapshot: { type: 'product', name: product.name, sku: product.sku || '', price: product.price, stock: product.stock ?? 0, category: String(product.category || '') } };
    resetDashboardCaches();
    sendJson(res, 200, { success: true, message: 'Product deleted', data: null });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

async function handleUpload(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  const user = await requireStaff(req, res, ['products:write', 'inventory:write']);
  if (!user) return;

  const parsed = assertAllowedImage(await parseImageUpload(req));
  const { hasValidImageSignature } = require('../../backend/dist/middleware/upload');
  if (!hasValidImageSignature(parsed)) {
    sendJson(res, 400, {
      success: false,
      message: 'The image file is invalid or corrupted',
    });
    return;
  }

  const { uploadProductImage } = require('../../backend/dist/services/upload.service');
  const result = await uploadProductImage(parsed.buffer, parsed.mimetype);
  sendJson(res, 201, { success: true, message: 'Uploaded', data: result });
}

async function handleCouponRoutes(req, res, route) {
  const user = await requireStaff(req, res, ['coupons']);
  if (!user) return;

  const couponService = require('../../backend/dist/services/coupon.service');

  if (route === 'coupons' && req.method === 'GET') {
    const items = await couponService.listCoupons();
    sendJson(res, 200, { success: true, message: 'Success', data: items });
    return;
  }

  if (route === 'coupons' && req.method === 'POST') {
    const body = validated('couponSchema', await readJsonBody(req));
    const item = await couponService.createCoupon(body);
    sendJson(res, 201, { success: true, message: 'Coupon created', data: item });
    return;
  }

  const match = route.match(/^coupons\/([^/]+)$/);
  if (!match) {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  const id = match[1];
  if (req.method === 'PATCH') {
    const body = validated('couponSchema', await readJsonBody(req), true);
    const item = await couponService.updateCoupon(id, body);
    sendJson(res, 200, { success: true, message: 'Coupon updated', data: item });
    return;
  }

  if (req.method === 'DELETE') {
    await couponService.deleteCoupon(id);
    sendJson(res, 200, { success: true, message: 'Coupon deleted', data: null });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

async function handleOrderRoutes(req, res, route, query) {
  const orderService = require('../../backend/dist/services/order.service');

  if (route === 'orders' && req.method === 'GET') {
    const user = await requireStaff(req, res, ['orders:read']);
    if (!user) return;
    const { page, limit } = paging(query);
    const result = await orderService.listAllOrders(page, limit, query.status, query.q, { from: query.from, to: query.to }, query.sort, query.deposit, query.origin);
    sendJson(res, 200, paginated(result.items, result.page, result.limit, result.total));
    return;
  }

  // POST /admin/orders — an order from social media, the phone or the shop, entered by staff
  if (route === 'orders' && req.method === 'POST') {
    const user = await requireStaff(req, res, ['orders:write']);
    if (!user) return;
    const body = validated('manualOrderSchema', await readJsonBody(req));
    const order = await orderService.createManualOrder(body, String(user._id));
    // The new order still holds purchase costs: only for staff allowed to see them
    const { hideCostsFor } = require('../../backend/dist/utils/hideCosts');
    sendJson(res, 201, { success: true, message: 'Order added', data: hideCostsFor(user.role, order) });
    return;
  }

  const statusMatch = route.match(/^orders\/([^/]+)\/status$/);
  if (statusMatch && req.method === 'PATCH') {
    const user = await requireStaff(req, res, ['orders:write']);
    if (!user) return;
    const { updateOrderStatusSchema } = require('../../backend/dist/validators/schemas');
    const parsed = updateOrderStatusSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendJson(res, 400, { success: false, message: 'Invalid status update' });
      return;
    }
    const body = parsed.data;
    const order = await orderService.updateOrderStatus(statusMatch[1], body.orderStatus, body.note, body.adminNote, {
      reason: body.reason,
      rescheduledFor: body.rescheduledFor,
      staffNote: body.staffNote,
      depositOverride: body.depositOverride,
      by: String(user._id),
    });
    resetDashboardCaches();
    const fresh = await orderService.getOrderById(String(order._id));
    sendJson(res, 200, { success: true, message: 'Order updated', data: fresh });
    return;
  }

  const depositMatch = route.match(/^orders\/([^/]+)\/deposit$/);
  if (depositMatch && req.method === 'PATCH') {
    const user = await requireStaff(req, res, ['orders:write']);
    if (!user) return;
    const { orderDepositSchema } = require('../../backend/dist/validators/schemas');
    const parsed = orderDepositSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendJson(res, 400, { success: false, message: 'Invalid deposit details' });
      return;
    }
    const order = await orderService.setOrderDeposit(depositMatch[1], parsed.data);
    resetDashboardCaches();
    sendJson(res, 200, { success: true, message: 'Deposit updated', data: order });
    return;
  }

  const match = route.match(/^orders\/([^/]+)$/);
  if (match && req.method === 'GET') {
    const user = await requireStaff(req, res, ['orders:read']);
    if (!user) return;
    const item = await orderService.getOrderById(match[1]);
    sendJson(res, 200, { success: true, message: 'Success', data: item });
    return;
  }

  if (match && req.method === 'DELETE') {
    const user = await requireStaff(req, res, ['orders:write']);
    if (!user) return;
    const body = validated('deleteWithReasonSchema', await readJsonBody(req));
    const done = await orderService.deleteOrder(match[1], { isOwner: user.role === 'admin', reason: body.reason, stock: body.stock, by: String(user._id) });
    req.__staffNote = done;
    resetDashboardCaches();
    sendJson(res, 200, { success: true, message: 'Order deleted', data: null });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

async function handlePushRoutes(req, res, route) {
  const user = await requireStaff(req, res, ['push']);
  if (!user) return;

  const pushService = require('../../backend/dist/services/push.service');

  if (route === 'push' && req.method === 'GET') {
    const data = await pushService.getPushOverview(String(user._id));
    sendJson(res, 200, { success: true, message: 'Success', data });
    return;
  }

  if ((route === 'push/send' || route === 'push/test') && req.method === 'POST') {
    const { pushSendSchema } = require('../../backend/dist/validators/schemas');
    const parsed = pushSendSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendJson(res, 400, {
        success: false,
        message: parsed.error.issues?.[0]?.message || 'Validation failed',
      });
      return;
    }

    if (route === 'push/test') {
      const result = await pushService.sendTestPush(parsed.data, String(user._id));
      sendJson(res, 200, { success: true, message: 'Test sent', data: result });
      return;
    }

    const campaign = await pushService.sendPushCampaign(parsed.data, {
      id: String(user._id),
      name: user.name,
    });
    sendJson(res, 201, { success: true, message: 'Notification sent', data: campaign });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

module.exports = async (req, res) => {
  try {
    const { pathname, query } = parseUrl(req.url || '');
    const route = (
      query.__route
        ? String(query.__route)
        : pathname.replace(/^\/api\/v1\/admin\/?/, '')
    )
      .replace(/^\/+|\/+$/g, '');

    // POST /admin/email-test — send a sample email to the signed-in staff member
    if (route === 'email-test' && req.method === 'POST') {
      const user = await requireStaff(req, res, ['settings']);
      if (!user) return;
      const { emailTestSchema } = require('../../backend/dist/validators/schemas');
      const parsed = emailTestSchema.safeParse(await readJsonBody(req));
      if (!parsed.success) {
        sendJson(res, 400, { success: false, message: 'Unknown email type' });
        return;
      }
      const { sendTestEmail } = require('../../backend/dist/services/emailTest.service');
      const result = await sendTestEmail(String(user._id), parsed.data.type);
      sendJson(res, 200, { success: true, message: `Test email sent to ${result.sentTo}`, data: result });
      return;
    }

    // GET/POST /admin/emails — staff emails to customers, with a sent log
    if (route === 'emails') {
      const user = await requireStaff(req, res, ['messages']);
      if (!user) return;
      const manual = require('../../backend/dist/services/manualEmail.service');
      if (req.method === 'GET') {
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
        const result = await manual.listSentEmails(page, limit, query.to ? String(query.to) : undefined);
        sendJson(res, 200, paginated(result.items, result.page, result.limit, result.total));
        return;
      }
      if (req.method === 'POST') {
        const { manualEmailSchema } = require('../../backend/dist/validators/schemas');
        const parsed = manualEmailSchema.safeParse(await readJsonBody(req));
        if (!parsed.success) {
          sendJson(res, 400, { success: false, message: 'Check the email address, subject and message' });
          return;
        }
        const result = await manual.sendManualEmail({ ...parsed.data, sentBy: String(user._id) });
        sendJson(res, 200, { success: true, message: `Email sent to ${result.sentTo}`, data: result });
        return;
      }
      sendJson(res, 405, { success: false, message: 'Method not allowed' });
      return;
    }

    // Settings page category CRUD — keep off the slow Express lambda.
    if (
      route === 'categories' ||
      route.startsWith('categories/')
    ) {
      if (req.method === 'GET') {
        sendJson(res, 405, { success: false, message: 'Use GET /categories' });
        return;
      }
      await handleCategoryMutation(req, res, route);
      return;
    }

    // Product form brand create/update — keep off the slow Express lambda.
    if (route === 'brands' || route.startsWith('brands/')) {
      if (req.method === 'GET') {
        sendJson(res, 405, { success: false, message: 'Use GET /brands' });
        return;
      }
      await handleBrandMutation(req, res, route);
      return;
    }

    // Stock edits go through the inventory ledger in Express (reason + approval + audit log)
    if (/^products\/[^/]+\/inventory$/.test(route)) {
      await delegateToExpress(req, res, route, query);
      return;
    }

    // Variant groups are handled by Express
    if (/^products\/[^/]+\/variants$/.test(route)) {
      await delegateToExpress(req, res, route, query);
      return;
    }

    // Admin product CRUD — keep off the slow Express lambda.
    if (route === 'products/import-photos' || route === 'products/move-photos') {
      await delegateToExpress(req, res, route, query);
      return;
    }
    if (route === 'products' || route.startsWith('products/')) {
      await handleProductRoutes(req, res, route);
      return;
    }

    // Product image upload (multipart) — keep off the slow Express lambda.
    if (route === 'upload') {
      await handleUpload(req, res);
      return;
    }

    // Coupons list + CRUD
    if (route === 'coupons' || route.startsWith('coupons/')) {
      await handleCouponRoutes(req, res, route);
      return;
    }

    // Refunds, returns and "Return & refund" are recorded by the Express app
    if (/^orders\/[^/]+\/(refunds|returns|return-refund|contacts|deposit-receipt|deposit-proofs(\/[a-f0-9]{24})?)$/.test(route)) {
      await delegateToExpress(req, res, route, query);
      return;
    }

    // Orders list/detail + status updates
    if (route === 'orders' || route.startsWith('orders/')) {
      await handleOrderRoutes(req, res, route, query);
      return;
    }

    // Customer management (list, profile, edits, wholesale, export) lives in Express
    if (route === 'customers' || route.startsWith('customers/')) {
      await delegateToExpress(req, res, route, query);
      return;
    }

    // Browser push notifications: overview + send
    if (route === 'push' || route.startsWith('push/')) {
      await handlePushRoutes(req, res, route);
      return;
    }

    if (req.method !== 'GET') {
      await delegateToExpress(req, res, route, query);
      return;
    }

    const { page, limit } = paging(query);

    if (!route || route === 'dashboard') {
      const user = await requireStaff(req, res, [
        'dashboard',
        'orders:read',
        'inventory:write',
        'messages',
        'coupons',
      ]);
      if (!user) return;
      const now = Date.now();
      const { getDashboardStats, dashboardStatsFor } = require('../../backend/dist/services/admin.service');
      // One cached summary; each role only receives the parts it may see
      if (dashboardCache.data && now - dashboardCache.at < DASHBOARD_CACHE_MS) {
        sendJson(res, 200, { success: true, message: 'Success', data: dashboardStatsFor(dashboardCache.data, user.role) });
        return;
      }
      const stats = await getDashboardStats();
      dashboardCache = { at: now, data: stats };
      sendJson(res, 200, { success: true, message: 'Success', data: dashboardStatsFor(stats, user.role) });
      return;
    }

    // Dashboard sales analytics (owner view); profit only with the "reports" permission
    if (route === 'dashboard/sales' && req.method === 'GET') {
      const user = await requireStaff(req, res, ['dashboard']);
      if (!user) return;
      const { salesAnalytics, SALES_RANGES } = require('../../backend/dist/services/dashboard.service');
      const { hasPermission } = require('../../backend/dist/permissions');
      const raw = Number(query.days);
      const range = SALES_RANGES.includes(raw) ? raw : 14;
      const withProfit = hasPermission(user.role, 'reports');
      const data = await cachedPart(`sales:${range}:${withProfit}`, () => salesAnalytics(range, withProfit));
      sendJson(res, 200, { success: true, message: 'Success', data });
      return;
    }

    // Dashboard net-profit card (was handed to the full app: slow on a fresh start)
    if (route === 'profit/summary' && req.method === 'GET') {
      const user = await requireStaff(req, res, ['reports']);
      if (!user) return;
      const { profitSummary } = require('../../backend/dist/services/profit.service');
      const { SALES_RANGES } = require('../../backend/dist/services/dashboard.service');
      const raw = Number(query.days);
      const range = SALES_RANGES.includes(raw) ? raw : 14;
      const data = await cachedPart(`profit:${range}`, () => profitSummary(range));
      sendJson(res, 200, { success: true, message: 'Success', data });
      return;
    }

    // Admin → Analytics (owner view); profit only with the "reports" permission
    if (route === 'analytics' && req.method === 'GET') {
      const user = await requireStaff(req, res, ['dashboard']);
      if (!user) return;
      const { analyticsReport, SALES_RANGES } = require('../../backend/dist/services/dashboard.service');
      const { hasPermission } = require('../../backend/dist/permissions');
      const raw = Number(query.days);
      const range = SALES_RANGES.includes(raw) ? raw : 30;
      const data = await analyticsReport(range, hasPermission(user.role, 'reports'));
      sendJson(res, 200, { success: true, message: 'Success', data });
      return;
    }

    // Empty the test data (Admin → Security), owner only: what each group holds now. The delete
    // itself (POST) goes to the Express route above (delegateToExpress): validation, rate limit
    if (route === 'reset-data') {
      const user = await requireStaff(req, res, ['users:manage']);
      if (!user) return;
      const reset = require('../../backend/dist/services/resetData.service');
      sendJson(res, 200, { success: true, message: 'Success', data: await reset.resetPreview() });
      return;
    }

    // Team history (Admin → Team history), owner only
    if (route === 'team-history' && req.method === 'GET') {
      const user = await requireStaff(req, res, ['users:manage']);
      if (!user) return;
      const activity = require('../../backend/dist/services/staffActivity.service');
      const staff = typeof query.staff === 'string' && query.staff ? query.staff : undefined;
      const data = await activity.teamHistory(activity.periodDays(query.days), staff);
      sendJson(res, 200, { success: true, message: 'Success', data });
      return;
    }

    // Staff activity (Admin → Roles), owner only
    const activityMatch = route.match(/^team-activity(?:\/([a-f0-9]{24}))?$/i);
    if (activityMatch && req.method === 'GET') {
      const user = await requireStaff(req, res, ['users:manage']);
      if (!user) return;
      const activity = require('../../backend/dist/services/staffActivity.service');
      const days = activity.periodDays(query.days);
      const data = activityMatch[1] ? await activity.staffActivity(activityMatch[1], days) : await activity.teamActivity(days);
      sendJson(res, 200, { success: true, message: 'Success', data });
      return;
    }

    if (route === 'users') {
      const user = await requireStaff(req, res, ['users:manage']);
      if (!user) return;
      const { listUsers } = require('../../backend/dist/services/admin.service');
      const result = await listUsers(page, limit, query.q, query.role);
      sendJson(res, 200, paginated(result.items, result.page, result.limit, result.total));
      return;
    }

    if (route === 'messages') {
      const user = await requireStaff(req, res, ['messages']);
      if (!user) return;
      const { listMessages } = require('../../backend/dist/services/admin.service');
      const result = await listMessages(page, limit, query.status);
      sendJson(res, 200, paginated(result.items, result.page, result.limit, result.total));
      return;
    }

    if (route === 'subscribers') {
      const user = await requireStaff(req, res, ['messages']);
      if (!user) return;
      const { listSubscribers } = require('../../backend/dist/services/admin.service');
      const items = await listSubscribers();
      sendJson(res, 200, { success: true, message: 'Success', data: items });
      return;
    }

    await delegateToExpress(req, res, route, query);
  } catch (err) {
    console.error('Fast admin failed:', err);
    sendError(res, err);
  }
};
