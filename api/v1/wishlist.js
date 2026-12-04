const path = require('path');
const { connectMongo } = require('../_lib/mongo');
const { sendJson, readJsonBody, sendError } = require('../_lib/http');
const { requireUser } = require('../_lib/auth');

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

function resolveRoute(pathname, query, resource = 'wishlist') {
  if (query.__route) {
    return String(query.__route).replace(/^\/+|\/+$/g, '');
  }
  const prefix =
    resource === 'notifications' ? /^\/api\/v1\/notifications\/?/ : /^\/api\/v1\/wishlist\/?/;
  return pathname.replace(prefix, '').replace(/\/$/, '');
}

async function handleNotifications(req, res, userId, route) {
  const notificationService = require('../../backend/dist/services/notification.service');

  if (!route && req.method === 'GET') {
    const [items, unread] = await Promise.all([
      notificationService.listNotifications(userId),
      notificationService.unreadCount(userId),
    ]);
    sendJson(res, 200, {
      success: true,
      message: 'Success',
      data: { items, unread },
    });
    return;
  }

  if (route === 'read-all' && req.method === 'POST') {
    const items = await notificationService.markAllRead(userId);
    sendJson(res, 200, { success: true, message: 'Success', data: items });
    return;
  }

  const readMatch = route.match(/^([^/]+)\/read$/);
  if (readMatch && req.method === 'PATCH') {
    const item = await notificationService.markRead(userId, readMatch[1]);
    sendJson(res, 200, { success: true, message: 'Success', data: item });
    return;
  }

  sendJson(res, 405, { success: false, message: 'Method not allowed' });
}

module.exports = async (req, res) => {
  try {
    await connectMongo();

    const user = await requireUser(req, res);
    if (!user) return;

    const userId = user._id.toString();
    const { pathname, query } = parseUrl(req.url || '');
    const resource = query.__resource === 'notifications' ? 'notifications' : 'wishlist';
    const route = resolveRoute(pathname, query, resource);

    // Notifications rewritten here to stay under the Hobby 12-function limit.
    if (resource === 'notifications') {
      await handleNotifications(req, res, userId, route);
      return;
    }

    // The wishlist was removed from the shop: only notifications are served here
    sendJson(res, 404, { success: false, message: 'Not found' });
    return;
  } catch (err) {
    console.error('Fast notifications failed:', err);
    sendError(res, err);
  }
};
