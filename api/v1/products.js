const path = require('path');
const { connectMongo } = require('../_lib/mongo');
const { paging } = require('../_lib/paging');
const { sendJson, sendError, cachePublic, cachePrivate } = require('../_lib/http');
const { requireStaff } = require('../_lib/auth');
const { rateLimit } = require('../_lib/rateLimit');

const backendNodeModules = path.join(__dirname, '../../backend/node_modules');
if (!module.paths.includes(backendNodeModules)) {
  module.paths.unshift(backendNodeModules);
}

function parseUrl(url = '') {
  const [pathname, queryString = ''] = url.split('?');
  return {
    pathname,
    query: Object.fromEntries(new URLSearchParams(queryString)),
  };
}

function resolveRoute(pathname, query) {
  if (query.__route) {
    return String(query.__route).replace(/^\/+|\/+$/g, '');
  }
  return pathname.replace(/^\/api\/v1\/products\/?/, '').replace(/\/$/, '');
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    sendJson(res, 405, { success: false, message: 'Method not allowed' });
    return;
  }

  try {
    await connectMongo();

    const { pathname, query: raw } = parseUrl(req.url || '');

    // GET /images/:id — uploaded product photos stored in MongoDB
    if (raw.__resource === 'images') {
      const { getStoredImage, STORED_IMAGE_CACHE } = require('../../backend/dist/services/upload.service');
      const image = await getStoredImage(String(raw.__route || ''));
      if (!image) {
        sendJson(res, 404, { success: false, message: 'Image not found' });
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', image.contentType);
      res.setHeader('Content-Length', String(image.data.length));
      res.setHeader('Cache-Control', STORED_IMAGE_CACHE);
      res.end(image.data);
      return;
    }

    const route = resolveRoute(pathname, raw);
    const catalog = require('../../backend/dist/services/catalog.service');

    // Reviews were removed from the shop
    if (route.includes('/reviews')) {
      sendJson(res, 404, { success: false, message: 'Not found' });
      return;
    }

    // GET /products/:id/recommendations — "Complete your setup"
    const recommendationsMatch = route.match(/^([a-f0-9]{24})\/recommendations$/i);
    if (recommendationsMatch) {
      const { getRecommendations } = require('../../backend/dist/services/recommendation.service');
      const items = await getRecommendations(recommendationsMatch[1]);
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
      sendJson(res, 200, { success: true, message: 'Success', data: items });
      return;
    }

    // GET /products/compare?ids=
    if (route === 'compare') {
      const ids = String(raw.ids || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(0, 4);
      const items = await catalog.getProductsByIds(ids);
      cachePublic(res);
      sendJson(res, 200, { success: true, message: 'Success', data: items });
      return;
    }

    // GET /products/:slug
    if (route) {
      const product = await catalog.getProductBySlug(route);
      cachePublic(res);
      sendJson(res, 200, { success: true, message: 'Success', data: product });
      return;
    }

    // GET /products
    // Never more than 100 products per request (the shop asks for at most 60)
    const { page, limit } = paging(raw, 12);
    const isAdmin = raw.admin === 'true';
    if (isAdmin) {
      // Any staff member, as on the Express route: orders staff search products in Admin → Orders → New order
      const user = await requireStaff(req, res);
      if (!user) return;
    }

    // Searches are limited per connection (random words always skip the shared cache)
    if (!isAdmin && String(raw.q || '').trim() && !(await rateLimit(req, res, 'search'))) return;

    const result = await catalog.listProducts({
      page,
      limit,
      sort: raw.sort,
      q: raw.q,
      category: raw.category,
      brand: raw.brand,
      minPrice: raw.minPrice !== undefined ? Number(raw.minPrice) : undefined,
      maxPrice: raw.maxPrice !== undefined ? Number(raw.maxPrice) : undefined,
      featured: raw.featured === 'true',
      carousel: raw.carousel === 'true',
      inStock: raw.inStock === 'true',
      onSale: raw.onSale === 'true',
      ids: typeof raw.ids === 'string' ? raw.ids : undefined,
      setup: typeof raw.setup === 'string' ? raw.setup : undefined,
      admin: isAdmin,
      isActive: toBool(raw.isActive),
      condition: raw.condition,
      placement: raw.placement,
    });

    // Admin list (hidden products too) is never shared; the shop list is
    if (isAdmin) cachePrivate(res);
    else cachePublic(res);
    sendJson(res, 200, {
      success: true,
      message: 'Success',
      data: result.items,
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        pages: Math.ceil(result.total / result.limit) || 1,
        // No exact match: related products for these words (the shop says so)
        ...(result.related ? { related: result.related } : {}),
      },
    });
  } catch (err) {
    console.error('Fast products failed:', err);
    sendError(res, err);
  }
};

function toBool(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}
