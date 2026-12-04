/** Helpers for Admin → Products → "Complete your setup" (pages/admin/CompleteSetupAdmin.tsx): kind names and the compact product shape. */
import type { Product, SetupProductRef } from '@/types'
import { adminShopTexts } from '@/store/adminLangStore'

export function kindLabel(kind?: string) {
  if (!kind) return ''
  const key = kind.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()) as keyof ReturnType<typeof adminShopTexts>['setupKind']
  // The accessory kind in the admin language (the shop has these names in all three)
  return adminShopTexts().setupKind[key] ?? kind
}

/** Product from a list/search result → the compact shape used on this page. */
export function toRef(p: Product): SetupProductRef {
  return {
    _id: p._id,
    name: p.name,
    sku: p.sku,
    slug: p.slug,
    image: p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url || '',
    price: p.price,
    stock: p.stock,
    isActive: p.isActive,
    category: typeof p.category === 'object' && p.category ? p.category.name : '',
  }
}
