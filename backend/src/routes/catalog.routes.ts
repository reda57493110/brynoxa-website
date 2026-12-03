import { Router } from 'express';
import * as catalog from '../controllers/catalog.controller';
import { validate } from '../middleware/validate';
import { optionalAuth, requireAuth, requirePermission } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { searchLimiter, uploadLimiter } from '../middleware/rateLimit';
import {
  categorySchema,
  brandSchema,
  productSchema,
  inventorySchema,
  setupPreviewSchema,
  setupSaveSchema,
  deleteWithReasonSchema,
  forUpdate,
} from '../validators/schemas';

const router = Router();

router.get('/categories', optionalAuth, catalog.getCategories);
router.get('/categories/:slug', catalog.getCategory);
// Adds the suggested sub-categories (Components › RAM, Storage…) missing under the main ones
router.post('/admin/categories/suggested', requireAuth, requirePermission('products:write'), catalog.addSuggestedCategories);
router.post(
  '/admin/categories',
  requireAuth,
  requirePermission('products:write'),
  validate(categorySchema),
  catalog.createCategory
);
router.patch(
  '/admin/categories/:id',
  requireAuth,
  requirePermission('products:write'),
  validate(forUpdate(categorySchema)),
  catalog.updateCategory
);
router.delete(
  '/admin/categories/:id',
  requireAuth,
  requirePermission('products:write'),
  catalog.deleteCategory
);

router.get('/brands', optionalAuth, catalog.getBrands);
router.post(
  '/admin/brands',
  requireAuth,
  requirePermission('products:write'),
  validate(brandSchema),
  catalog.createBrand
);
router.patch(
  '/admin/brands/:id',
  requireAuth,
  requirePermission('products:write'),
  validate(forUpdate(brandSchema)),
  catalog.updateBrand
);
router.delete(
  '/admin/brands/:id',
  requireAuth,
  requirePermission('products:write'),
  catalog.deleteBrand
);

router.get('/products', optionalAuth, searchLimiter, catalog.getProducts);
router.get('/products/compare', catalog.compareProducts);
router.get('/products/:slug', catalog.getProduct);
router.get('/products/:id/recommendations', catalog.productRecommendations);
router.get('/images/:id', catalog.getImage);
router.get(
  '/admin/products/:id',
  requireAuth,
  requirePermission('products:read'),
  catalog.getProductAdmin
);
// Admin → Complete your setup: hand-picked recommendations per main product
router.get('/admin/setup', requireAuth, requirePermission('products:read'), catalog.listSetups);
router.get('/admin/setup/:id', requireAuth, requirePermission('products:read'), catalog.getSetup);
router.put('/admin/setup/:id', requireAuth, requirePermission('products:write'), validate(setupSaveSchema), catalog.saveSetup);

// 'Complete your setup' preview for the product form (works before the product is saved)
router.post(
  '/admin/setup-preview',
  requireAuth,
  requirePermission('products:read'),
  validate(setupPreviewSchema),
  catalog.setupPreview
);
router.post(
  '/admin/products',
  requireAuth,
  requirePermission('products:write'),
  validate(productSchema),
  catalog.createProduct
);
router.post('/admin/products/import-photos', requireAuth, requirePermission('products:write'), catalog.importOutsidePhotos);
router.post('/admin/products/move-photos', requireAuth, requirePermission('products:write'), catalog.moveStoredPhotos);
router.patch(
  '/admin/products/:id',
  requireAuth,
  requirePermission('products:write'),
  validate(forUpdate(productSchema)),
  catalog.updateProduct
);
router.delete(
  '/admin/products/:id',
  requireAuth,
  requirePermission('products:delete'),
  validate(deleteWithReasonSchema),
  catalog.deleteProduct
);
router.post('/admin/products/:id/variants', requireAuth, requirePermission('products:write'), catalog.createVariant);
router.patch('/admin/products/:id/variants', requireAuth, requirePermission('products:write'), catalog.updateVariants);
router.delete('/admin/products/:id/variants', requireAuth, requirePermission('products:write'), catalog.leaveVariants);
router.patch(
  '/admin/products/:id/inventory',
  requireAuth,
  requirePermission('inventory:write'),
  validate(inventorySchema),
  catalog.updateInventory
);
router.post(
  '/admin/upload',
  requireAuth,
  requirePermission('products:write', 'inventory:write'),
  uploadLimiter,
  upload.single('image'),
  catalog.uploadImage
);

export default router;
