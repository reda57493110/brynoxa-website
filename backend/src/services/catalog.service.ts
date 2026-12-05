import { SETUP_CATEGORIES, isSetupId, sanitizeSetups } from '../utils/setups';
import { mixByCategory } from '../utils/mixByCategory';
import { searchAlternatives } from '../utils/searchWords';
import { getSettingsCached } from '../models/Settings';
import { HIDE_PRIVATE_PRODUCT_FIELDS } from '../utils/publicProduct';
import mongoose from 'mongoose';
import { Category } from '../models/Category';
import { Brand } from '../models/Brand';
import { Product } from '../models/Product';
import { ApiError } from '../utils/ApiError';
import { sanitizeDepositRule } from '../utils/deposit';
import { sanitizeSpecs, sanitizeSpecTemplate } from '../utils/specs';
import { sanitizeVariantLabel, syncVariantGroup, variantsOf } from './variants.service';
import { moveStock, withTransaction } from './inventoryLedger.service';
import { adjustStock } from './inventoryOps.service';
import { slugify, uniqueSlug } from '../utils/slugify';
import { deleteAbandonedUploads, deleteReplacedImage, deleteUnusedImages } from './upload.service';
import { copyOutsidePhotos } from './imageImport.service';
import { CATEGORY_SUGGESTIONS, MAIN_CATEGORY_SUGGESTIONS, MOVE_INSIDE, canonicalCategorySlug } from '../utils/categorySuggestions';

function looksLikeObjectId(value: string) {
  return mongoose.Types.ObjectId.isValid(value) && String(new mongoose.Types.ObjectId(value)) === value;
}

async function resolveCategoryId(category: string) {
  if (looksLikeObjectId(category)) return category;
  const doc = await Category.findOne({ slug: category }).select('_id');
  return doc?._id?.toString() || null;
}

async function resolveBrandId(brand: string) {
  if (looksLikeObjectId(brand)) return brand;
  const doc = await Brand.findOne({ slug: brand }).select('_id');
  return doc?._id?.toString() || null;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Search: every word must match somewhere — name, SKU, tags, short description, or the product's
 * category / brand name. "laptops" also finds "laptop". (Before, a single word only matched the
 * start of the SKU or name, so "laptop" or "gaming" found nothing.)
 */
/** The words of a search (at most 6), as the shop reads them. */
function searchWordsOf(q: string) {
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}\-_.+"]/gu, ''))
    .filter((w) => w.length >= 2)
    .slice(0, 6);
}

async function searchConditions(q: string) {
  const words = searchWordsOf(q);
  return Promise.all(
    words.map(async (word) => {
      // The word, its plural cut ("laptops" → "laptop") and words meaning the same in EN / FR / AR /
      // Darija ("screen" = "écran" = "شاشة" = "monitor"): any of them matches
      const rx = new RegExp(searchAlternatives(word).map(escapeRegex).join('|'), 'i');
      const [cats, brands] = await Promise.all([
        Category.find({ $or: [{ name: rx }, { slug: rx }] }).select('_id').lean(),
        Brand.find({ name: rx }).select('_id').lean(),
      ]);
      const or: Record<string, unknown>[] = [
        { name: rx },
        { sku: new RegExp(`^${escapeRegex(word)}`, 'i') },
        { tags: rx },
        { shortDescription: rx },
        // French / Arabic short texts typed in admin: found from the French / Arabic shop too
        { 'translations.fr.shortDescription': rx },
        { 'translations.ar.shortDescription': rx },
        // "i7", "rtx", "ryzen" find products by their processor / graphics card
        { 'specs.cpu': rx },
        { 'specs.gpu': rx },
      ];
      if (cats.length) or.push({ category: { $in: cats.map((c) => c._id) } });
      if (brands.length) or.push({ brand: { $in: brands.map((b) => b._id) } });
      return { $or: or };
    })
  );
}

/** Storefront-only: products must belong to an active category. */
const ACTIVE_CATEGORY_TTL_MS = 60_000;
let activeCategoryCache: { at: number; ids: mongoose.Types.ObjectId[] } = {
  at: 0,
  ids: [],
};

async function activeCategoryObjectIds() {
  const now = Date.now();
  if (now - activeCategoryCache.at < ACTIVE_CATEGORY_TTL_MS && activeCategoryCache.ids.length) {
    return activeCategoryCache.ids;
  }
  const cats = await Category.find({}).select('_id isActive slug parent').lean();
  const visible = visibleCategoryIds(cats);
  activeCategoryCache = {
    at: now,
    ids: cats.filter((c) => visible.has(String(c._id))).map((c) => c._id as mongoose.Types.ObjectId),
  };
  return activeCategoryCache.ids;
}

type CategoryNode = { _id: unknown; isActive?: boolean; slug?: string; parent?: unknown };

/** Shown in the shop: active, and every category above it active too (a hidden one hides its sub-categories). */
export function visibleCategoryIds(cats: CategoryNode[]) {
  const byId = new Map(cats.map((c) => [String(c._id), c]));
  const visible = new Set<string>();
  for (const c of cats) {
    let node: CategoryNode | undefined = c;
    let ok = true;
    for (let depth = 0; node && depth < 5; depth++) {
      if (node.isActive === false || node.slug === 'office' || node.slug === 'networking') ok = false;
      node = node.parent ? byId.get(String(node.parent)) : undefined;
    }
    if (ok) visible.add(String(c._id));
  }
  return visible;
}

/** A category and the ones inside it (sub-categories, and theirs): "Components" also lists RAM, Storage… */
export function categoryAndChildren(rootId: string, cats: CategoryNode[]) {
  const ids = new Set([String(rootId)]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of cats) {
      if (c.parent && ids.has(String(c.parent)) && !ids.has(String(c._id))) {
        ids.add(String(c._id));
        grew = true;
      }
    }
  }
  return [...ids];
}

/**
 * Where a category may sit: inside a main category only (two levels, like Components › RAM).
 * Not inside itself, not inside one of its own sub-categories, and a category that has
 * sub-categories stays a main category.
 */
async function checkParent(id: string | null, parent: string | null | undefined) {
  if (!parent) return;
  if (!mongoose.isValidObjectId(parent)) throw new ApiError(400, 'Choose an existing category to put it in');
  if (id && String(parent) === String(id)) throw new ApiError(400, 'A category cannot be inside itself');
  const target = await Category.findById(parent).select('parent').lean<{ parent?: unknown }>();
  if (!target) throw new ApiError(400, 'Choose an existing category to put it in');
  if (target.parent) throw new ApiError(400, 'Choose a main category: sub-categories cannot hold other sub-categories');
  if (id && (await Category.exists({ parent: id }))) {
    throw new ApiError(400, 'This category has sub-categories: it stays a main category');
  }
}

/**
 * Admin → "Add suggested categories": creates the missing main ones (Desktop PCs, Cameras), puts
 * Mice / Headphones / Keyboards inside Desktop PCs (MOVE_INSIDE, when they have no sub-categories)
 * and creates the suggested sub-categories missing under the main categories. Nothing is removed.
 */
export async function addSuggestedCategories() {
  // "camera" made in admin counts as Cameras (no second one)
  let taken = new Set((await Category.find({}).select('slug').lean()).flatMap((c) => [c.slug, canonicalCategorySlug(c.slug)]));
  let created = 0;
  const lastOrder = await Category.find({ parent: null }).select('sortOrder').lean();
  let order = Math.max(0, ...lastOrder.map((c) => Number(c.sortOrder) || 0));
  for (const m of MAIN_CATEGORY_SUGGESTIONS) {
    if (taken.has(m.slug)) continue;
    await Category.create({ name: m.name, slug: m.slug, description: m.description, parent: null, isActive: true, sortOrder: ++order });
    taken.add(m.slug);
    created++;
  }
  // Mice, Headphones, Keyboards → inside Desktop PCs
  let moved = 0;
  const topLevel = (await Category.find({ parent: null }).select('_id slug').lean()).map((m) => ({ ...m, canonical: canonicalCategorySlug(m.slug) }));
  for (const [target, slugs] of Object.entries(MOVE_INSIDE)) {
    const into = topLevel.find((m) => m.canonical === target);
    if (!into) continue;
    for (const m of topLevel.filter((x) => slugs.includes(x.canonical))) {
      if (await Category.exists({ parent: m._id })) continue;
      await Category.updateOne({ _id: m._id }, { $set: { parent: into._id } });
      moved++;
    }
  }
  const mains = (await Category.find({ parent: null }).select('_id slug').lean())
    .map((m) => ({ ...m, slug: canonicalCategorySlug(m.slug) }))
    .filter((m) => CATEGORY_SUGGESTIONS[m.slug]);
  taken = new Set((await Category.find({}).select('slug').lean()).flatMap((c) => [c.slug, canonicalCategorySlug(c.slug)]));
  for (const main of mains) {
    for (const [i, s] of (CATEGORY_SUGGESTIONS[main.slug] || []).entries()) {
      if (taken.has(s.slug)) continue;
      await Category.create({ name: s.name, slug: s.slug, description: s.description, parent: main._id, isActive: true, sortOrder: i });
      taken.add(s.slug);
      created++;
    }
  }
  invalidateActiveCategoryCache();
  return { created, moved, mains: mains.map((m) => m.slug) };
}

/** Call after category create/update/delete so storefront filters stay correct. */
export function invalidateActiveCategoryCache() {
  activeCategoryCache = { at: 0, ids: [] };
}

function categoryIsActive(category: unknown): boolean {
  if (!category || typeof category !== 'object') return false;
  const doc = category as { isActive?: boolean; slug?: string };
  if (doc.slug === 'office' || doc.slug === 'networking') return false;
  // Missing isActive on lean/partial populate → assume active only if not explicitly false
  return doc.isActive !== false;
}

/** Categories holding at least one product on sale, directly or through a sub-category */
export async function categoriesWithProducts(all: { _id: unknown; parent?: unknown }[]) {
  const counts = await Product.aggregate<{ _id: unknown }>([
    { $match: { isActive: true, category: { $ne: null } } },
    { $group: { _id: '$category' } },
  ]);
  const parentOf = new Map(all.map((c) => [String(c._id), c.parent ? String(c.parent) : '']));
  const out = new Set<string>();
  for (const c of counts) {
    // The category and the ones it sits in (two levels; a few steps at most)
    let id = String(c._id);
    for (let step = 0; id && step < 5 && !out.has(id); step++) {
      out.add(id);
      id = parentOf.get(id) || '';
    }
  }
  return out;
}

/** The shop's main categories: always listed, even before they have products (by address) */
export const ALWAYS_SHOWN_CATEGORIES = ['laptops', 'desktop-pcs', 'gaming-pcs'];

/**
 * Shop categories. Public: only those with something to buy (a customer never lands on an empty
 * page). `emptySubs`: also the empty sub-categories of the categories shown, marked `empty: true`
 * — the shop shows them as "Coming soon" (not clickable) so customers see what is planned.
 */
export async function listCategories(activeOnly = true, opts: { emptySubs?: boolean } = {}) {
  const filter: Record<string, unknown> = {
    slug: { $nin: ['office', 'networking'] },
  };
  if (activeOnly) filter.isActive = true;
  const items = await Category.find(filter).sort({ sortOrder: 1, name: 1 }).populate('parent', 'name slug');
  if (activeOnly) {
    // A sub-category of a hidden category is hidden too
    const all = await Category.find({}).select('_id isActive slug parent').lean();
    const visible = visibleCategoryIds(all);
    // Only categories with something to buy, in them or in their sub-categories: a customer never
    // lands on an empty page from the menu, the home page or the shop (the page itself still opens)
    const withProducts = await categoriesWithProducts(all);
    // ...except the main ones (Laptops, Desktop PCs, Gaming PCs): always there, even while empty
    const core = (c: { slug: string; parent?: unknown }) => !c.parent && ALWAYS_SHOWN_CATEGORIES.includes(canonicalCategorySlug(c.slug));
    const shown = new Set(items.filter((c) => visible.has(String(c._id)) && (withProducts.has(String(c._id)) || core(c))).map((c) => String(c._id)));
    if (!opts.emptySubs) return items.filter((c) => shown.has(String(c._id)));
    const parentId = (c: { parent?: unknown }) => {
      const p = c.parent as { _id?: unknown } | null | undefined;
      return p ? String(p._id ?? p) : '';
    };
    const empty = new Set(
      items
        .filter((c) => visible.has(String(c._id)) && !shown.has(String(c._id)) && shown.has(parentId(c)))
        .map((c) => String(c._id))
    );
    return items
      .filter((c) => shown.has(String(c._id)) || empty.has(String(c._id)))
      .map((c) => (empty.has(String(c._id)) ? { ...c.toObject(), empty: true } : c));
  }
  // Staff list: how many products each one holds (shown in Settings, needed before a delete)
  const counts = await Product.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: '$category', n: { $sum: 1 } } }]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return items.map((c) => ({ ...c.toObject(), productCount: byId.get(String(c._id)) || 0 }));
}

export async function getCategoryBySlug(slug: string) {
  if (slug === 'office' || slug === 'networking') throw new ApiError(404, 'Category not found');
  // With the category it sits in (for "Components › RAM"); hidden with a hidden main category
  const category = await Category.findOne({ slug, isActive: true }).populate('parent', 'name slug isActive');
  if (!category) throw new ApiError(404, 'Category not found');
  const parent = category.parent as unknown as { isActive?: boolean } | null;
  if (parent && parent.isActive === false) throw new ApiError(404, 'Category not found');
  return category;
}

export async function createCategory(data: {
  name: string;
  description?: string;
  image?: string;
  parent?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  specTemplate?: string | null;
}) {
  await checkParent(null, data.parent);
  let slug = slugify(data.name);
  const exists = await Category.findOne({ slug });
  if (exists) slug = uniqueSlug(data.name, Date.now().toString(36));

  const created = await Category.create({
    ...data,
    specTemplate: sanitizeSpecTemplate(data.specTemplate) || undefined,
    slug,
    parent: data.parent || null,
  });
  invalidateActiveCategoryCache();
  return created;
}

export async function updateCategory(id: string, data: Partial<{
  name: string;
  description: string;
  image: string;
  parent: string | null;
  isActive: boolean;
  sortOrder: number;
  specTemplate: string | null;
}>) {
  const category = await Category.findById(id);
  if (!category) throw new ApiError(404, 'Category not found');
  if (data.name && data.name !== category.name) {
    category.slug = slugify(data.name);
    category.name = data.name;
  }
  if (data.description !== undefined) category.description = data.description;
  const previousImage = category.image;
  if (data.image !== undefined) category.image = data.image;
  if (data.parent !== undefined) {
    await checkParent(id, data.parent);
    category.parent = (data.parent || null) as never;
  }
  if (data.isActive !== undefined) category.isActive = data.isActive;
  if (data.sortOrder !== undefined) category.sortOrder = data.sortOrder;
  const specTemplate = sanitizeSpecTemplate(data.specTemplate);
  if (specTemplate !== undefined) category.specTemplate = specTemplate || undefined;
  await category.save();
  invalidateActiveCategoryCache();
  // The old photo, when replaced or removed (unless something else shows it)
  await deleteReplacedImage(previousImage, category.image);
  await deleteAbandonedUploads();
  return category;
}

/**
 * Deletes a category together with its products (each one the same way as a product delete:
 * unused photos removed, variant groups updated). Orders keep their own copy of what was bought.
 * Deleting products needs the products:delete permission (`canDeleteProducts`).
 */
export async function deleteCategory(id: string, { canDeleteProducts = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Category not found');
  const category = await Category.findById(id);
  if (!category) throw new ApiError(404, 'Category not found');
  const productIds = (await Product.find({ category: id }, { _id: 1 }).lean()).map((p) => String(p._id));
  if (productIds.length && !canDeleteProducts) {
    throw new ApiError(403, 'This category has products, and deleting products needs the "delete products" permission');
  }
  for (const productId of productIds) {
    await deleteProduct(productId).catch((err) => {
      // Already gone (deleted at the same moment): nothing to do
      if (!(err instanceof ApiError && err.statusCode === 404)) throw err;
    });
  }
  // Sub-categories keep working, one level up
  await Category.updateMany({ parent: id }, { $set: { parent: category.parent ?? null } });
  await Category.deleteOne({ _id: id });
  invalidateActiveCategoryCache();
  await deleteReplacedImage(category.image);
  return category;
}

/**
 * Public list: active brands that at least one visible product uses (the shop filter only offers
 * brands the owner actually sells). Staff (`activeOnly = false`) get every brand, to pick from.
 */
export async function listBrands(activeOnly = true): Promise<unknown[]> {
  if (!activeOnly) {
    // Staff (Settings → Catalog → Brands, product form): every brand, with how many products use it
    const [brands, counts] = await Promise.all([
      Brand.find({}).sort({ name: 1 }).lean(),
      Product.aggregate<{ _id: unknown; n: number }>([{ $match: { brand: { $ne: null } } }, { $group: { _id: '$brand', n: { $sum: 1 } } }]),
    ]);
    const countOf = new Map(counts.map((c) => [String(c._id), c.n]));
    return brands.map((b) => ({ ...b, productCount: countOf.get(String(b._id)) ?? 0 }));
  }
  const used = await Product.distinct('brand', { isActive: true, brand: { $ne: null } });
  return Brand.find({ isActive: true, _id: { $in: used } }).sort({ name: 1 });
}

export async function createBrand(data: { name: string; logo?: string; isActive?: boolean }) {
  let slug = slugify(data.name);
  if (await Brand.findOne({ slug })) slug = uniqueSlug(data.name, Date.now().toString(36));
  return Brand.create({ ...data, slug });
}

export async function updateBrand(
  id: string,
  data: Partial<{ name: string; logo: string; isActive: boolean }>
) {
  const brand = await Brand.findById(id);
  if (!brand) throw new ApiError(404, 'Brand not found');
  if (data.name && data.name !== brand.name) {
    brand.name = data.name;
    brand.slug = slugify(data.name);
  }
  const previousLogo = brand.logo;
  if (data.logo !== undefined) brand.logo = data.logo;
  if (data.isActive !== undefined) brand.isActive = data.isActive;
  await brand.save();
  await deleteReplacedImage(previousLogo, brand.logo);
  return brand;
}

export async function deleteBrand(id: string) {
  const inUse = await Product.exists({ brand: id });
  if (inUse) throw new ApiError(400, 'Brand has products; reassign them first');
  const brand = await Brand.findByIdAndDelete(id);
  if (!brand) throw new ApiError(404, 'Brand not found');
  await deleteReplacedImage(brand.logo);
  return brand;
}

type ProductQuery = {
  page: number;
  limit: number;
  sort?: string;
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
  carousel?: boolean;
  inStock?: boolean;
  /** Deals: an old price (compareAtPrice) above the price */
  onSale?: boolean;
  /** Only these products (comma separated ids, 48 at most) */
  ids?: string;
  /** "Pick your setup": products ticked for it, or untagged ones from its categories */
  setup?: string;
  isActive?: boolean;
  admin?: boolean;
  condition?: string;
  /** Admin only: on the home page (deals / featured / carousel), in the top deals, or on neither. */
  placement?: string;
};

/**
 * Shop list. A search where no product matches every word ("screen lenovo" when no Lenovo is sold)
 * shows related products instead of nothing: the words that match nothing are left out, and
 * `related` tells the shop which words were used (shown as "No exact match… showing results for").
 */
export async function listProducts(query: ProductQuery) {
  const result = await listProductsExact(query);
  const words = searchWordsOf(query.q || '');
  if (result.total > 0 || query.admin || words.length < 2) return result;
  const found = await Promise.all(words.map(async (w) => (await listProductsExact({ ...query, q: w, page: 1, limit: 1 })).total > 0));
  const kept = words.filter((_, i) => found[i]);
  if (!kept.length) return result;
  const relaxed = await listProductsExact({ ...query, q: kept.join(' ') });
  // Each kept word matches alone, but maybe not together: then the first one (usually the product kind)
  const final = relaxed.total > 0 ? { ...relaxed, words: kept } : { ...(await listProductsExact({ ...query, q: kept[0] })), words: [kept[0]] };
  return { ...final, related: { words: final.words, dropped: words.filter((w) => !final.words.includes(w)) } };
}

async function listProductsExact(query: ProductQuery) {
  const filter: Record<string, unknown> = {};
  if (!query.admin) filter.isActive = true;
  else if (query.isActive !== undefined) filter.isActive = query.isActive;
  if (query.condition === 'new') filter.condition = { $in: ['new', null] };
  else if (query.condition === 'refurbished' || query.condition === 'used') filter.condition = query.condition;

  const q = query.q?.trim() || '';
  if (q) {
    const conditions = await searchConditions(q);
    if (conditions.length) filter.$and = conditions;
  }
  if (query.category) {
    const categoryId = await resolveCategoryId(query.category);
    if (!categoryId) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }
    // The category and its sub-categories; hidden ones are not browsable on the storefront
    const cats = await Category.find({}).select('_id isActive slug parent').lean();
    let ids = categoryAndChildren(categoryId, cats);
    if (!query.admin) {
      const visible = visibleCategoryIds(cats);
      if (!visible.has(String(categoryId))) {
        return { items: [], total: 0, page: query.page, limit: query.limit };
      }
      ids = ids.filter((x) => visible.has(x));
    }
    filter.category = ids.length === 1 ? ids[0] : { $in: ids };
  } else if (!query.admin) {
    const activeIds = await activeCategoryObjectIds();
    if (!activeIds.length) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }
    filter.category = { $in: activeIds };
  }
  if (query.brand) {
    const brandId = await resolveBrandId(query.brand);
    if (!brandId) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }
    filter.brand = brandId;
  }
  // One card per variant group in the shop (featured/carousel picks are shown as chosen)
  if (!query.admin && !query.featured && !query.carousel) filter.variantListed = { $ne: false };
  if (query.featured) filter.isFeatured = true;
  if (query.carousel) filter.isCarousel = true;
  if (query.admin && (query.placement === 'home' || query.placement === 'deals' || query.placement === 'none')) {
    const dealIds = ((await getSettingsCached()).homeDeals || []).map((id) => new mongoose.Types.ObjectId(id));
    const placementFilter =
      query.placement === 'deals'
        ? { _id: { $in: dealIds } }
        : query.placement === 'home'
          ? { $or: [{ isFeatured: true }, { isCarousel: true }, { _id: { $in: dealIds } }] }
          : { isFeatured: { $ne: true }, isCarousel: { $ne: true }, _id: { $nin: dealIds } };
    filter.$and = [...((filter.$and as unknown[]) || []), placementFilter];
  }
  if (query.inStock) filter.stock = { $gt: 0 };
  if (query.ids) {
    const ids = query.ids.split(',').map((x) => x.trim()).filter((x) => looksLikeObjectId(x)).slice(0, 48);
    filter._id = { $in: ids };
  }
  if (isSetupId(query.setup)) {
    const setupCats = await Category.find({ slug: { $in: SETUP_CATEGORIES[query.setup] } }).select('_id').lean();
    filter.$and = [
      ...((filter.$and as unknown[]) || []),
      { $or: [{ setups: query.setup }, { 'setups.0': { $exists: false }, category: { $in: setupCats.map((c) => c._id) } }] },
    ];
  }
  if (query.onSale) filter.$and = [...((filter.$and as unknown[]) || []), { $expr: { $gt: ['$compareAtPrice', '$price'] } }];
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {};
    if (query.minPrice !== undefined) (filter.price as Record<string, number>).$gte = query.minPrice;
    if (query.maxPrice !== undefined) (filter.price as Record<string, number>).$lte = query.maxPrice;
  }

  let sort: Record<string, 1 | -1 | { $meta: string }> = { createdAt: -1 };
  if (query.featured) {
    sort = { featuredAt: -1, createdAt: -1 };
  } else if (query.carousel) {
    sort = { carouselAt: -1, createdAt: -1 };
  } else {
    switch (query.sort) {
      case 'price_asc':
        sort = { price: 1 };
        break;
      case 'price_desc':
        sort = { price: -1 };
        break;
      case 'rating':
        sort = { averageRating: -1 };
        break;
      case 'popular':
        sort = { soldCount: -1 };
        break;
      case 'name':
        sort = { name: 1 };
        break;
      default:
        sort = { createdAt: -1 };
    }
  }

  const skip = (query.page - 1) * query.limit;

  // Admin: the storefront's own order — home page top to bottom, Shop header, other shop
  // products (newest first), hidden products last. Ranked over all matches, then paged.
  if (query.admin && query.sort === 'placement') {
    const ranks = await storefrontRanks();
    const lite = await Product.find(filter).select('_id isActive createdAt').lean<{ _id: unknown; isActive: boolean; createdAt: Date }[]>();
    const rankOf = (p: { _id: unknown; isActive: boolean }) => ranks.get(String(p._id)) ?? (p.isActive ? 1000 : 100000);
    lite.sort((a, b) => rankOf(a) - rankOf(b) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const pageIds = lite.slice(skip, skip + query.limit).map((p) => p._id);
    const docs = await Product.find({ _id: { $in: pageIds } })
      .populate('category', 'name slug isActive specTemplate')
      .populate('brand', 'name slug logo')
      .lean();
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    const items = pageIds.map((id) => byId.get(String(id))).filter((d): d is NonNullable<typeof d> => Boolean(d));
    return { items, total: lite.length, page: query.page, limit: query.limit };
  }

  // Shop "Recommended" (sort=mixed): one product of each main category in turn, then paged
  if (query.sort === 'mixed' && !query.featured && !query.carousel) {
    const [lite, cats] = await Promise.all([
      Product.find(filter).select('_id category createdAt').lean<{ _id: unknown; category?: unknown; createdAt: Date }[]>(),
      Category.find({}).select('_id parent').lean<{ _id: unknown; parent?: unknown }[]>(),
    ]);
    const parent = new Map(cats.map((c) => [String(c._id), c.parent ? String(c.parent) : null]));
    const mainOf = (id: string | null) => (id ? (parent.get(id) ?? id) : 'none');
    const order = mixByCategory(
      lite.map((p) => ({ id: String(p._id), category: p.category ? String(p.category) : null, createdAt: new Date(p.createdAt).getTime() })),
      mainOf
    );
    const pageIds = order.slice(skip, skip + query.limit);
    const docs = await Product.find({ _id: { $in: pageIds } })
      .select(query.admin ? '' : `-description -translations.fr.description -translations.ar.description ${HIDE_PRIVATE_PRODUCT_FIELDS}`)
      .populate('category', 'name slug isActive specTemplate')
      .populate('brand', 'name slug logo')
      .lean();
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    const items = pageIds.map((id) => byId.get(id)).filter((d): d is NonNullable<typeof d> => Boolean(d));
    return { items, total: lite.length, page: query.page, limit: query.limit };
  }

  const listQuery = Product.find(filter)
    // Shop cards use the short description; the long one is loaded by the product page
    .select(query.admin ? '' : `-description -translations.fr.description -translations.ar.description ${HIDE_PRIVATE_PRODUCT_FIELDS}`)
    .skip(skip)
    .limit(query.limit)
    .populate('category', 'name slug isActive specTemplate')
    .populate('brand', 'name slug logo')
    .lean();

  listQuery.sort(sort as never);

  const [items, total] = await Promise.all([listQuery, Product.countDocuments(filter)]);

  return { items, total, page: query.page, limit: query.limit };
}

type RankedProduct = { _id: unknown; price: number; compareAtPrice?: number | null; stock: number };

/**
 * Position of each product on the storefront, using the same queries and rules as the storefront
 * (pages/store/Home.tsx, useHomeDeals, useHeroProduct): top deals 0–3, Featured card 20, Featured
 * row 30+, Shop header 100. Products not listed here are ranked by the caller.
 */
async function storefrontRanks(): Promise<Map<string, number>> {
  const settings = await getSettingsCached();
  const ranks = new Map<string, number>();
  const set = (id: unknown, rank: number) => {
    const key = String(id);
    const current = ranks.get(key);
    if (current === undefined || rank < current) ranks.set(key, rank);
  };
  const discount = (p: RankedProduct) =>
    p.compareAtPrice && p.compareAtPrice > p.price ? 1 - p.price / p.compareAtPrice : 0;

  const [featured, carousel, featuredInStock] = await Promise.all([
    listProducts({ page: 1, limit: 4, featured: true }),
    listProducts({ page: 1, limit: 12, carousel: true }),
    listProducts({ page: 1, limit: 12, featured: true, inStock: true }),
  ]);
  const featuredItems = featured.items as unknown as RankedProduct[];
  const carouselItems = carousel.items as unknown as RankedProduct[];
  const featuredStock = featuredInStock.items as unknown as RankedProduct[];

  // 1. Top deals (Settings, or the older single home product, or automatic)
  const legacy = settings.pageHeroProducts?.home || '';
  const dealsHidden = !settings.homeDeals?.length && legacy === 'none';
  const dealIds = settings.homeDeals?.length ? settings.homeDeals : legacy && legacy !== 'none' ? [legacy] : [];
  let deals: RankedProduct[] = [];
  if (dealIds.length) {
    const found = (await getProductsByIds(dealIds)) as unknown as RankedProduct[];
    const byId = new Map(found.map((p) => [String(p._id), p]));
    deals = dealIds.map((id) => byId.get(id)).filter((p): p is RankedProduct => Boolean(p && p.stock > 0));
  }
  if (!deals.length && !dealsHidden) {
    const pool = featuredStock.length
      ? featuredStock
      : ((await listProducts({ page: 1, limit: 12, inStock: true })).items as unknown as RankedProduct[]);
    deals = [...pool].sort((a, b) => discount(b) - discount(a)).slice(0, 4);
  }
  deals.forEach((p, i) => set(p._id, i));

  // 2. Featured card, 3. Featured row (carousel products, or the next featured ones)
  if (featuredItems[0]) set(featuredItems[0]._id, 20);
  const row = carouselItems.length ? carouselItems : featuredItems.slice(1);
  row.forEach((p, i) => set(p._id, 30 + i));

  // 4. Shop page header (chosen, or the first featured in stock, or the newest in stock)
  const shopSetting = settings.pageHeroProducts?.shop || '';
  if (shopSetting !== 'none') {
    let header: RankedProduct | undefined
    if (shopSetting) {
      const [chosen] = (await getProductsByIds([shopSetting])) as unknown as RankedProduct[];
      if (chosen && chosen.stock > 0) header = chosen;
    }
    if (!header) {
      header =
        featuredStock[0] ??
        ((await listProducts({ page: 1, limit: 1, inStock: true })).items as unknown as RankedProduct[])[0];
    }
    if (header) set(header._id, 100);
  }
  return ranks;
}

export async function getProductBySlug(slug: string) {
  const product = await Product.findOne({ slug, isActive: true })
    .select(HIDE_PRIVATE_PRODUCT_FIELDS)
    .populate('category', 'name slug isActive specTemplate')
    .populate('brand', 'name slug logo');
  if (!product) throw new ApiError(404, 'Product not found');
  if (!categoryIsActive(product.category)) {
    throw new ApiError(404, 'Product not found');
  }
  return Object.assign(product.toJSON(), { variants: await variantsOf(product, true) });
}

/** Valid, unique product ids (never the product itself), max 12, in the given order. */
function sanitizeRecommended(input: unknown, selfId?: string): mongoose.Types.ObjectId[] {
  if (!Array.isArray(input)) return [];
  const ids = [...new Set(input.map((v) => String(v)))].filter(
    (id) => looksLikeObjectId(id) && id !== selfId
  );
  return ids.slice(0, 12).map((id) => new mongoose.Types.ObjectId(id));
}

/** Hidden automatic suggestions: unique valid ids (max 50). */
function sanitizeHidden(input: unknown, selfId?: string): mongoose.Types.ObjectId[] {
  if (!Array.isArray(input)) return [];
  const ids = [...new Set(input.map((v) => String(v)))].filter((id) => looksLikeObjectId(id) && id !== selfId);
  return ids.slice(0, 50).map((id) => new mongoose.Types.ObjectId(id));
}

/** A valid cost price, or undefined to leave it unset (empty / null / negative). */
function costPriceOf(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

export async function getProductById(id: string) {
  const product = await Product.findById(id)
    .select('+costPrice')
    .populate('category', 'name slug isActive specTemplate')
    .populate('brand', 'name slug logo')
    .populate('recommended', 'name sku slug images price stock isActive')
    .populate('recommendedHidden', 'name sku slug images price stock isActive');
  if (!product) throw new ApiError(404, 'Product not found');
  return Object.assign(product.toJSON(), { variants: await variantsOf(product, false) });
}

export async function createProduct(data: Record<string, unknown>) {
  const name = data.name as string;
  let slug = slugify(name);
  if (await Product.findOne({ slug })) slug = uniqueSlug(name, Date.now().toString(36));

  const sku = String(data.sku).toUpperCase();
  if (await Product.findOne({ sku })) throw new ApiError(409, 'SKU already exists');

  const isFeatured = Boolean(data.isFeatured);
  const isCarousel = Boolean(data.isCarousel);
  // Opening stock is recorded in the inventory ledger, not written silently
  const openingStock = Math.max(0, Math.floor(Number(data.stock) || 0));
  // Photos pasted from other shops are copied into our own storage
  if (Array.isArray(data.images)) data = { ...data, images: (await copyOutsidePhotos(data.images as never)).images };
  const product = await Product.create({
    ...data,
    stock: 0,
    condition: ['new', 'refurbished', 'used'].includes(String(data.condition)) ? data.condition : 'new',
    serialTracking: Boolean(data.serialTracking),
    deposit: sanitizeDepositRule(data.deposit) ?? undefined,
    recommended: sanitizeRecommended(data.recommended),
    costPrice: costPriceOf(data.costPrice),
    recommendedOnly: Boolean(data.recommendedOnly),
    recommendedHidden: sanitizeHidden(data.recommendedHidden),
    specs: sanitizeSpecs(data.specs) ?? {},
    specTemplate: sanitizeSpecTemplate(data.specTemplate) || undefined,
    setups: sanitizeSetups(data.setups)?.length ? sanitizeSetups(data.setups) : undefined,
    slug,
    sku,
    isFeatured,
    featuredAt: isFeatured ? new Date() : null,
    isCarousel,
    carouselAt: isCarousel ? new Date() : null,
  });
  if (openingStock > 0) {
    await withTransaction((session) =>
      moveStock(
        {
          product: product._id,
          qty: openingStock,
          from: 'external',
          to: 'available',
          type: 'stock-adjustment',
          reason: 'Opening stock when the product was created',
          unitCost: typeof product.costPrice === 'number' ? product.costPrice : undefined,
        },
        session
      )
    );
    product.stock = openingStock;
  }
  await deleteAbandonedUploads();
  return product;
}

export async function updateProduct(id: string, data: Record<string, unknown>) {
  const product = await Product.findById(id);
  if (!product) throw new ApiError(404, 'Product not found');
  const previousImages = product.images.map(({ url, publicId }) => ({ url, publicId }));
  // Photos pasted from other shops are copied into our own storage
  if (Array.isArray(data.images)) data = { ...data, images: (await copyOutsidePhotos(data.images as never)).images };

  if (data.name && data.name !== product.name) {
    product.name = data.name as string;
    product.slug = slugify(data.name as string);
  }
  const fields = [
    'description',
    'shortDescription',
    'translations',
    'category',
    'brand',
    'images',
    'price',
    'compareAtPrice',
    'condition',
    'conditionNote',
    'serialTracking',
    'inventoryLocation',
    'lowStockThreshold',
    'tags',
    'isActive',
  ] as const;

  for (const key of fields) {
    if (data[key] !== undefined) {
      (product as unknown as Record<string, unknown>)[key] = data[key];
    }
  }
  // Specs are replaced as a whole (the form always sends the full set); omitted = untouched
  const specs = sanitizeSpecs(data.specs);
  // Setups ticked in admin; none = back to "by its category"
  const setups = sanitizeSetups(data.setups);
  if (setups) product.set('setups', setups.length ? setups : undefined);
  if (specs) product.set('specs', specs);
  const specTemplate = sanitizeSpecTemplate(data.specTemplate);
  if (specTemplate !== undefined) product.specTemplate = specTemplate || undefined;
  const variantLabel = sanitizeVariantLabel(data.variantLabel);
  if (variantLabel !== undefined && product.variantGroup) product.variantLabel = variantLabel || undefined;

  if (data.deposit !== undefined) {
    const deposit = sanitizeDepositRule(data.deposit);
    if (deposit) product.deposit = deposit;
    else product.set('deposit', undefined);
  }

  if (data.costPrice !== undefined) {
    const cost = costPriceOf(data.costPrice);
    if (cost === undefined) product.set('costPrice', undefined);
    else product.costPrice = cost;
  }

  if (data.recommended !== undefined) {
    product.recommended = sanitizeRecommended(data.recommended, String(product._id));
  }
  if (data.recommendedOnly !== undefined) {
    product.recommendedOnly = Boolean(data.recommendedOnly);
  }
  // "Similar products": valid, unique, never the product itself, 8 at most (empty = automatic)
  if (data.similar !== undefined) {
    product.similar = sanitizeRecommended(data.similar, String(product._id)).slice(0, 8);
  }
  if (data.recommendedHidden !== undefined) {
    product.recommendedHidden = sanitizeHidden(data.recommendedHidden, String(product._id));
  }

  if (data.isFeatured !== undefined) {
    const next = Boolean(data.isFeatured);
    if (next) product.featuredAt = new Date();
    else product.featuredAt = null;
    product.isFeatured = next;
  }

  if (data.isCarousel !== undefined) {
    const next = Boolean(data.isCarousel);
    if (next) product.carouselAt = new Date();
    else product.carouselAt = null;
    product.isCarousel = next;
  }

  if (data.sku) {
    const sku = String(data.sku).toUpperCase();
    const clash = await Product.findOne({ sku, _id: { $ne: id } });
    if (clash) throw new ApiError(409, 'SKU already exists');
    product.sku = sku;
  }

  await product.save();
  // Which product of a variant group represents it in the shop can change with its status
  if (data.isActive !== undefined && product.variantGroup) await syncVariantGroup(product.variantGroup);

  const currentUrls = new Set(product.images.map((img) => img.url));
  await deleteUnusedImages(previousImages.filter((img) => !currentUrls.has(img.url)));
  await deleteAbandonedUploads();

  return product.populate(['category', 'brand']);
}

export async function deleteProduct(id: string) {
  const product = await Product.findByIdAndDelete(id);
  if (!product) throw new ApiError(404, 'Product not found');
  await deleteUnusedImages(product.images);
  await syncVariantGroup(product.variantGroup);
  return product;
}

/**
 * Inventory page quick edit. The low-stock threshold is a plain setting; a different stock number
 * becomes a logged stock adjustment (reason + approval rights required) — never a silent write.
 */
export async function updateInventory(
  id: string,
  input: { stock?: number; lowStockThreshold?: number; reason?: string },
  actor: { id: string; canApprove: boolean }
) {
  const product = await Product.findById(id);
  if (!product) throw new ApiError(404, 'Product not found');
  if (input.lowStockThreshold !== undefined) {
    product.lowStockThreshold = input.lowStockThreshold;
    await product.save();
  }
  if (input.stock !== undefined && input.stock !== product.stock) {
    if (!input.reason?.trim()) throw new ApiError(400, 'Give a reason for changing the stock count');
    await adjustStock(
      { productId: id, bucket: 'available', delta: input.stock - product.stock, reason: input.reason },
      actor
    );
  }
  return Product.findById(id);
}

export async function getProductsByIds(ids: string[]) {
  const activeIds = await activeCategoryObjectIds();
  if (!activeIds.length) return [];
  return Product.find({
    _id: { $in: ids },
    isActive: true,
    category: { $in: activeIds },
  })
    .select(HIDE_PRIVATE_PRODUCT_FIELDS)
    .populate('category', 'name slug isActive specTemplate')
    .populate('brand', 'name slug');
}
