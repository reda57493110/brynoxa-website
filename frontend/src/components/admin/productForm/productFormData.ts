/** Form values of the admin product form (pages/admin/ProductForm.tsx): their shape, the empty form, a saved product turned into form values, and the save helpers. */
import type { Dispatch, SetStateAction } from 'react'
import { adminApi } from '@/api/adminApi'
import { brandsApi } from '@/api/brandsApi'
import { at } from '@/i18n/admin'
import { toPicked, type PickedProduct } from '@/lib/recommended'
import type { Brand, Product, ProductCondition } from '@/types'

export type FormImage = { url: string; publicId?: string }

export type ProductFormState = {
  name: string
  sku: string
  description: string
  shortDescription: string
  translations: { fr: { description: string; shortDescription: string }; ar: { description: string; shortDescription: string } }
  category: string
  brand: string
  price: number
  compareAtPrice: number
  costPrice: string
  depositType: 'none' | 'fixed' | 'percent'
  depositValue: number
  stock: number
  condition: ProductCondition
  conditionNote: string
  serialTracking: boolean
  inventoryLocation: string
  tags: string
  setups: string[]
  isFeatured: boolean
  isCarousel: boolean
  isActive: boolean
  images: FormImage[]
  recommended: PickedProduct[]
  recommendedOnly: boolean
  recommendedHidden: PickedProduct[]
}

export type SetProductForm = Dispatch<SetStateAction<ProductFormState>>

export const EMPTY_PRODUCT_FORM: ProductFormState = {
  name: '',
  sku: '',
  description: '',
  shortDescription: '',
  translations: { fr: { description: '', shortDescription: '' }, ar: { description: '', shortDescription: '' } },
  category: '',
  brand: '',
  price: 0,
  compareAtPrice: 0,
  costPrice: '',
  depositType: 'none',
  depositValue: 0,
  stock: 0,
  condition: 'new',
  conditionNote: '',
  serialTracking: false,
  inventoryLocation: '',
  tags: '',
  setups: [],
  isFeatured: false,
  isCarousel: false,
  isActive: true,
  images: [],
  recommended: [],
  recommendedOnly: false,
  recommendedHidden: [],
}

/** A saved product as form values (main photo first). */
export function formFromProduct(p: Product): ProductFormState {
  const images = [...(p.images || [])]
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)))
    .map(({ url, publicId }) => ({ url, publicId }))
  const brandName =
    typeof p.brand === 'string' ? '' : (p.brand as Brand)?.name || ''
  return {
    name: p.name,
    sku: p.sku,
    description: p.description,
    shortDescription: p.shortDescription || '',
    translations: {
      fr: { description: p.translations?.fr?.description || '', shortDescription: p.translations?.fr?.shortDescription || '' },
      ar: { description: p.translations?.ar?.description || '', shortDescription: p.translations?.ar?.shortDescription || '' },
    },
    category: typeof p.category === 'string' ? p.category : p.category._id,
    brand: brandName,
    price: p.price,
    compareAtPrice: p.compareAtPrice || 0,
    costPrice: p.costPrice != null ? String(p.costPrice) : '',
    depositType: p.deposit?.type ?? ('none' as const),
    depositValue: p.deposit?.value ?? 0,
    stock: p.stock,
    condition: p.condition ?? ('new' as const),
    conditionNote: p.conditionNote || '',
    serialTracking: Boolean(p.serialTracking),
    inventoryLocation: p.inventoryLocation || '',
    tags: (p.tags || []).join(', '),
    setups: p.setups ?? [],
    isFeatured: p.isFeatured,
    isCarousel: Boolean(p.isCarousel),
    isActive: p.isActive,
    images,
    recommended: (p.recommended || [])
      .filter((r): r is Product => typeof r === 'object' && r !== null)
      .map(toPicked),
    recommendedOnly: Boolean(p.recommendedOnly),
    recommendedHidden: (p.recommendedHidden || [])
      .filter((r): r is Product => typeof r === 'object' && r !== null)
      .map(toPicked),
  }
}

export async function resolveBrandId(name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(at('pe.brandRequired'))
  const existing = (await brandsApi.list(true)).data.data
  const match = existing.find((b) => b.name.toLowerCase() === trimmed.toLowerCase())
  if (match) return match._id
  const created = await adminApi.brands.create({ name: trimmed })
  return created.data.data._id
}

/** SKU made from the name when left empty, e.g. "HP-ELITEBOOK-830-K3F9". */
export function autoSku(name: string) {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  return `${base || 'PRODUCT'}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
}
