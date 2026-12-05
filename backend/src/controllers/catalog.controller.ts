import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess, sendPaginated } from '../utils/ApiResponse';
import * as catalog from '../services/catalog.service';
import { copyCatalogOutsidePhotos } from '../services/imageImport.service';
import * as variants from '../services/variants.service';
import { getRecommendations, previewRecommendations } from '../services/recommendation.service';
import * as setupService from '../services/setup.service';
import { getStoredImage, STORED_IMAGE_CACHE, uploadProductImage } from '../services/upload.service';
import { hasValidImageSignature } from '../middleware/upload';
import { paginationQuerySchema } from '../validators/schemas';
import { param } from '../utils/params';
import { hasPermission, isStaffRole } from '../permissions';
import { ApiError } from '../utils/ApiError';

export const getCategories = asyncHandler(async (req: Request, res: Response) => {
  const admin = isStaffRole(req.user?.role) && req.query.all === 'true';
  const items = await catalog.listCategories(!admin, { emptySubs: req.query.emptySubs === 'true' });
  sendSuccess(res, items);
});

export const getCategory = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.getCategoryBySlug(param(req, 'slug'));
  sendSuccess(res, item);
});

export const addSuggestedCategories = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, await catalog.addSuggestedCategories(), 'Suggested sub-categories added');
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.createCategory(req.body);
  sendSuccess(res, item, 'Category created', 201);
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.updateCategory(param(req, 'id'), req.body);
  sendSuccess(res, item, 'Category updated');
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  await catalog.deleteCategory(param(req, 'id'), { canDeleteProducts: hasPermission(req.user?.role, 'products:delete') });
  sendSuccess(res, null, 'Category deleted');
});

export const getBrands = asyncHandler(async (req: Request, res: Response) => {
  const admin = isStaffRole(req.user?.role) && req.query.all === 'true';
  const items = await catalog.listBrands(!admin);
  sendSuccess(res, items);
});

export const createBrand = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.createBrand(req.body);
  sendSuccess(res, item, 'Brand created', 201);
});

export const updateBrand = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.updateBrand(param(req, 'id'), req.body);
  sendSuccess(res, item, 'Brand updated');
});

export const deleteBrand = asyncHandler(async (req: Request, res: Response) => {
  await catalog.deleteBrand(param(req, 'id'));
  sendSuccess(res, null, 'Brand deleted');
});

export const getProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = paginationQuerySchema.parse(req.query);
  const admin = isStaffRole(req.user?.role) && req.query.admin === 'true';
  const isActive =
    req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
  const placement = typeof req.query.placement === 'string' ? req.query.placement : undefined;
  const result = await catalog.listProducts({ ...query, admin, isActive, placement });
  sendPaginated(res, result.items, {
    page: result.page,
    limit: result.limit,
    total: result.total,
    // No exact match: related products for these words (the shop says so)
    ...('related' in result && result.related ? { related: result.related } : {}),
  });
});

export const getProduct = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.getProductBySlug(param(req, 'slug'));
  sendSuccess(res, item);
});

export const getProductAdmin = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.getProductById(param(req, 'id'));
  sendSuccess(res, item);
});

export const listSetups = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, await setupService.listConfiguredSetups());
});

export const getSetup = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await setupService.getSetup(param(req, 'id')));
});

export const saveSetup = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await setupService.saveSetup(param(req, 'id'), req.body), 'Recommendations saved');
});

export const setupPreview = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await previewRecommendations(req.body));
});

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.createProduct(req.body);
  sendSuccess(res, item, 'Product created', 201);
});

/** Admin → Products: copy photos linked from other websites into our storage (a few per call). */
export const importOutsidePhotos = asyncHandler(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { dryRun?: unknown; skip?: unknown };
  const skip = Array.isArray(body.skip) ? body.skip.map(String).filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(0, 500) : [];
  sendSuccess(res, await copyCatalogOutsidePhotos({ dryRun: body.dryRun === true, skip }));
});

/** Admin → Products: move photos stored in MongoDB to Cloudinary (a few per call). */
export const moveStoredPhotos = asyncHandler(async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { dryRun?: unknown; skip?: unknown };
  const skip = Array.isArray(body.skip) ? body.skip.map(String).filter((k) => /^(category:)?[a-f0-9]{24}$/i.test(k)).slice(0, 500) : [];
  const { moveStoredPhotos: move } = await import('../services/photoMove.service');
  sendSuccess(res, await move({ dryRun: body.dryRun === true, skip }));
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const item = await catalog.updateProduct(param(req, 'id'), req.body);
  sendSuccess(res, item, 'Product updated');
});

export const createVariant = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body || {};
  const item = body.productId
    ? await variants.linkVariant(param(req, 'id'), String(body.productId), body)
    : await variants.createVariant(param(req, 'id'), body);
  sendSuccess(res, item, 'Variant added', 201);
});

export const updateVariants = asyncHandler(async (req: Request, res: Response) => {
  const items = await variants.updateVariantGroup(param(req, 'id'), req.body || {});
  sendSuccess(res, items, 'Variants updated');
});

export const leaveVariants = asyncHandler(async (req: Request, res: Response) => {
  await variants.leaveVariantGroup(param(req, 'id'));
  sendSuccess(res, null, 'Removed from variants');
});

export const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const { deleteReason, noteStaffAction } = await import('../utils/deleteReason');
  const reason = deleteReason(req.body?.reason);
  const product = await catalog.deleteProduct(param(req, 'id'));
  noteStaffAction(req, { reason, detail: `${product.name}${product.sku ? ` (${product.sku})` : ''}`.slice(0, 300), snapshot: { type: 'product', name: product.name, sku: product.sku || '', price: product.price, stock: product.stock ?? 0, category: String(product.category || '') } });
  sendSuccess(res, null, 'Product deleted');
});

export const updateInventory = asyncHandler(async (req: Request, res: Response) => {
  const role = (req as Request & { user?: { userId: string; role: string } }).user;
  const item = await catalog.updateInventory(param(req, 'id'), req.body, {
    id: role!.userId,
    canApprove: hasPermission(role!.role, 'inventory:approve'),
  });
  sendSuccess(res, item, 'Inventory updated');
});

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ success: false, message: 'No file uploaded' });
    return;
  }
  if (!hasValidImageSignature(req.file)) {
    throw new ApiError(400, 'The image file is invalid or corrupted');
  }
  const result = await uploadProductImage(req.file.buffer, req.file.mimetype);
  sendSuccess(res, result, 'Uploaded', 201);
});

export const getImage = asyncHandler(async (req: Request, res: Response) => {
  const image = await getStoredImage(String(req.params.id));
  if (!image) throw new ApiError(404, 'Image not found');
  res.setHeader('Content-Type', image.contentType);
  res.setHeader('Cache-Control', STORED_IMAGE_CACHE);
  res.send(image.data);
});

export const compareProducts = asyncHandler(async (req: Request, res: Response) => {
  const ids = String(req.query.ids || '')
    .split(',')
    .filter(Boolean)
    .slice(0, 4);
  const items = await catalog.getProductsByIds(ids);
  sendSuccess(res, items);
});

export const productRecommendations = asyncHandler(async (req: Request, res: Response) => {
  const items = await getRecommendations(param(req, 'id'));
  sendSuccess(res, items);
});
