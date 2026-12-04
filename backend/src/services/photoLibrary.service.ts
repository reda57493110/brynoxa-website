import { cloudinary, cloudinaryConfigured } from '../config/cloudinary';
import { Product } from '../models/Product';
import { Category } from '../models/Category';
import { Brand } from '../models/Brand';
import { StoredImage, STORED_IMAGE_PATH } from '../models/StoredImage';
import { publicIdFromUrl } from './upload.service';

/**
 * Admin → Catalog → Photos: every photo the shop uses (products, categories, brands) with where it
 * is kept — Cloudinary, the database, or an outside link — and its real size: weight in bytes,
 * width × height and format (read from Cloudinary's list, or the database). Also the Cloudinary
 * photos nothing uses any more. The shop always shows smaller, compressed copies of these photos.
 */

export type PhotoStore = 'cloudinary' | 'database' | 'outside';
export type PhotoRow = {
  kind: 'product' | 'category' | 'brand';
  ownerId: string;
  ownerName: string;
  url: string;
  primary: boolean;
  store: PhotoStore;
  bytes: number | null;
  width: number | null;
  height: number | null;
  format: string | null;
};

type CloudinaryInfo = { bytes: number; width: number; height: number; format: string; createdAt?: string };

const CACHE_MS = 5 * 60 * 1000;
let cloudCache: { at: number; data: Map<string, CloudinaryInfo> } | null = null;

/** Cloudinary's own list of the shop's photos (folder brynoxa/), a few pages, cached 5 minutes */
async function cloudinaryResources(): Promise<Map<string, CloudinaryInfo> | null> {
  if (!cloudinaryConfigured) return null;
  if (cloudCache && Date.now() - cloudCache.at < CACHE_MS) return cloudCache.data;
  const out = new Map<string, CloudinaryInfo>();
  try {
    let cursor: string | undefined;
    for (let page = 0; page < 6; page++) {
      const res = (await Promise.race([
        cloudinary.api.resources({ type: 'upload', resource_type: 'image', prefix: 'brynoxa/', max_results: 500, ...(cursor ? { next_cursor: cursor } : {}) }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ])) as { resources?: { public_id: string; bytes: number; width: number; height: number; format: string; created_at?: string }[]; next_cursor?: string } | null;
      if (!res) break;
      for (const r of res.resources ?? []) out.set(r.public_id, { bytes: r.bytes, width: r.width, height: r.height, format: r.format, createdAt: r.created_at });
      cursor = res.next_cursor;
      if (!cursor) break;
    }
    cloudCache = { at: Date.now(), data: out };
    return out;
  } catch {
    return cloudCache?.data ?? null;
  }
}

export function storeOf(url: string): PhotoStore {
  if (url.startsWith(STORED_IMAGE_PATH)) return 'database';
  if (/^https:\/\/res\.cloudinary\.com\//i.test(url)) return 'cloudinary';
  return 'outside';
}

export async function photoLibrary() {
  const [products, categories, brands, cloud] = await Promise.all([
    Product.find({}).select('name images').lean(),
    Category.find({ image: { $nin: [null, ''] } }).select('name image').lean(),
    Brand.find({ logo: { $nin: [null, ''] } }).select('name logo').lean(),
    cloudinaryResources(),
  ]);

  const rows: Omit<PhotoRow, 'store' | 'bytes' | 'width' | 'height' | 'format'>[] = [];
  for (const p of products) {
    (p.images || []).forEach((img, i) => {
      if (img?.url) rows.push({ kind: 'product', ownerId: String(p._id), ownerName: p.name, url: img.url, primary: Boolean(img.isPrimary) || i === 0 });
    });
  }
  for (const c of categories) if (c.image) rows.push({ kind: 'category', ownerId: String(c._id), ownerName: c.name, url: c.image, primary: true });
  for (const b of brands) if (b.logo) rows.push({ kind: 'brand', ownerId: String(b._id), ownerName: b.name, url: b.logo, primary: true });

  // Photos kept in the database: their weight
  const dbIds = rows.map((r) => r.url).filter((u) => u.startsWith(STORED_IMAGE_PATH)).map((u) => u.slice(STORED_IMAGE_PATH.length)).filter((id) => /^[a-f0-9]{24}$/i.test(id));
  const stored = dbIds.length ? await StoredImage.find({ _id: { $in: dbIds } }).select('size contentType').lean() : [];
  const dbInfo = new Map(stored.map((s) => [String(s._id), s]));

  const used = new Set<string>();
  const items: PhotoRow[] = rows.map((r) => {
    const store = storeOf(r.url);
    let info: { bytes: number | null; width: number | null; height: number | null; format: string | null } = { bytes: null, width: null, height: null, format: null };
    if (store === 'cloudinary') {
      const id = publicIdFromUrl(r.url);
      if (id) used.add(id);
      const c = id ? cloud?.get(id) : undefined;
      if (c) info = { bytes: c.bytes, width: c.width, height: c.height, format: c.format };
    } else if (store === 'database') {
      const s = dbInfo.get(r.url.slice(STORED_IMAGE_PATH.length));
      if (s) info = { bytes: s.size, width: null, height: null, format: s.contentType?.replace('image/', '') || null };
    }
    return { ...r, store, ...info };
  });
  items.sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));

  const sum = (list: PhotoRow[]) => ({ count: list.length, bytes: list.reduce((a, r) => a + (r.bytes ?? 0), 0) });
  const unused = cloud ? [...cloud.entries()].filter(([id]) => !used.has(id)) : [];
  return {
    cloudinary: { connected: cloudinaryConfigured, listed: Boolean(cloud) },
    summary: {
      all: sum(items),
      cloudinary: sum(items.filter((r) => r.store === 'cloudinary')),
      database: sum(items.filter((r) => r.store === 'database')),
      outside: { count: items.filter((r) => r.store === 'outside').length },
      big: items.filter((r) => (r.bytes ?? 0) > 1024 * 1024).length,
      unused: { count: unused.length, bytes: unused.reduce((a, [, c]) => a + c.bytes, 0) },
    },
    items,
  };
}
