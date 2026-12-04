import { useEffect, useMemo, useRef, useState } from 'react'
import { hasPermission } from '@/lib/permissions'
import { useAuthStore } from '@/store/authStore'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { categoriesApi } from '@/api/categoriesApi'
import { brandsApi } from '@/api/brandsApi'
import { uploadApi } from '@/api/uploadApi'
import { prepareImageForUpload } from '@/lib/prepareImage'
import { getErrorMessage } from '@/api/client'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useToastStore } from '@/store/toastStore'
import { childrenOf, mainCategories, withSubCategories } from '@/lib/categoryTree'
import { cn } from '@/lib/cn'
import { SETUP_ICON, SETUP_IDS, setupsFor } from '@/lib/setups'
import type { Brand, Category, Product, ProductCondition } from '@/types'
import { RecommendedPicker } from '@/components/admin/RecommendedPicker'
import { toPicked, type PickedProduct } from '@/lib/recommended'
import { SetupPreview } from '@/components/admin/SetupPreview'
import { SpecsEditor } from '@/components/admin/SpecsEditor'
import { VariantsPanel, defaultVariantOptions } from '@/components/admin/VariantsPanel'
import { createVersions, validateVersionRows, type VersionRow } from '@/components/admin/VariantRows'
import { variantLabel, variantableFields } from '@/lib/variants'
import { SPEC_FIELDS } from '@/lib/specs'
import { productNameHint } from '@/lib/productNameHint'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { useAdminShopTexts, useAdminT } from '@/store/adminLangStore'
import { at, type AdminKey, currentAdminLang } from '@/i18n/admin'
import {
  distribute,
  draftEntries,
  draftToSpecs,
  isTemplateId,
  templateForCategory,
  validateDraft,
  type SpecDraft,
} from '@/lib/specs'

type ImageSource = 'gallery' | 'url'
type FormImage = { url: string; publicId?: string }

const MAX_IMAGES = 8

async function resolveBrandId(name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(at('pe.brandRequired'))
  const existing = (await brandsApi.list(true)).data.data
  const match = existing.find((b) => b.name.toLowerCase() === trimmed.toLowerCase())
  if (match) return match._id
  const created = await adminApi.brands.create({ name: trimmed })
  return created.data.data._id
}

const FORM_SECTIONS: { id: string; label: AdminKey }[] = [
  { id: 'pf-basics', label: 'pe.sec.basics' },
  { id: 'pf-pricing', label: 'pe.sec.pricing' },
  { id: 'pf-photos', label: 'pe.sec.photos' },
  { id: 'pf-specs', label: 'pe.sec.specs' },
  { id: 'pf-versions', label: 'pe.sec.versions' },
  { id: 'pf-description', label: 'pe.sec.description' },
  { id: 'pf-more', label: 'pe.sec.more' },
  { id: 'pf-visibility', label: 'pe.sec.visibility' },
]

/** SKU made from the name when left empty, e.g. "HP-ELITEBOOK-830-K3F9". */
function autoSku(name: string) {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
  return `${base || 'PRODUCT'}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
}

/** Section title inside the form grid (jump target). */
function FormSection({ id, title }: { id: string; title: string }) {
  return (
    <h2
      id={id}
      className="scroll-mt-28 border-t border-[var(--border)] pt-4 font-display text-sm font-semibold first:border-t-0 first:pt-0 sm:col-span-2 sm:text-base"
    >
      {title}
    </h2>
  )
}

/** Invisible jump target for blocks that already carry their own title. */
function FormAnchor({ id }: { id: string }) {
  return <div id={id} aria-hidden="true" className="-mb-4 scroll-mt-28 sm:col-span-2" />
}

/** Sticky row of section shortcuts for the long product form. */
function FormJumpBar({ hasVersions }: { hasVersions: boolean }) {
  const tr = useAdminT()
  return (
    <nav
      aria-label={tr('pe.formSections')}
      className="sticky top-14 z-20 -mx-3 flex gap-1.5 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg)]/95 px-3 py-2 backdrop-blur [scrollbar-width:none] sm:top-16 sm:mx-0 sm:rounded-xl sm:border sm:px-2 [&::-webkit-scrollbar]:hidden"
    >
      {FORM_SECTIONS.filter((s) => hasVersions || s.id !== 'pf-versions').map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => {
            const el = document.getElementById(s.id)
            if (!el) return
            const offset = window.innerWidth >= 640 ? 136 : 112 // top bar + this bar
            window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' })
          }}
          className="h-8 shrink-0 rounded-full border border-[var(--border)] px-3 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--brand)] hover:text-[var(--fg)]"
        >
          {tr(s.label)}
        </button>
      ))}
    </nav>
  )
}

/** Tip under the product name so it can be found on Google (see lib/productNameHint). */
function NameTip({ name, brand }: { name: string; brand: string }) {
  const tr = useAdminT()
  const hint = productNameHint(name, brand)
  if (!hint) return null
  const text = tr(`pe.nameTip.${hint}` as AdminKey)
  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-2.5 py-1.5 text-xs text-[var(--fg)]">
      <SiteIcon name="search" size={13} className="mt-0.5 shrink-0 text-[var(--warning)]" />
      {text}
    </p>
  )
}

export function ProductForm() {
  // Setup names (Gaming, Study…) as the shop says them, in the admin language
  const shopTexts = useAdminShopTexts()
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToastStore((s) => s.push)
  const tr = useAdminT()

  const categories = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => (await categoriesApi.list(true)).data.data as Category[],
  })
  // Store settings are the owner's: catalog staff get no storage-location suggestions and no Settings links
  const canOpenSettings = hasPermission(useAuthStore((s) => s.user?.role), 'settings')
  const adminSettings = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await adminApi.settings.get()).data.data,
    enabled: canOpenSettings,
  })
  const existing = useQuery({
    queryKey: ['admin-product', id],
    queryFn: async () => (await adminApi.products.get(id!)).data.data,
    enabled: isEdit,
  })

  const fileRef = useRef<HTMLInputElement>(null)
  const [imageSource, setImageSource] = useState<ImageSource>('gallery')
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const [urlDraft, setUrlDraft] = useState('')
  const [form, setForm] = useState<{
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
  }>({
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
  })
  const initialFormRef = useRef(JSON.stringify(form))

  // Specifications: fields come from the category's template (or a type picked for this product)
  const [specs, setSpecs] = useState<SpecDraft | null>(null)
  const [specOverride, setSpecOverride] = useState('')
  const [showSpecErrors, setShowSpecErrors] = useState(false)
  // Saved specs waiting to be placed into the template (new product: none)
  const [pendingSpecs, setPendingSpecs] = useState<[string, string][] | null>(isEdit ? null : [])
  const initialSpecsRef = useRef<string | null>(isEdit ? null : JSON.stringify({ specs: {}, type: '' }))

  // Versions (same product with other RAM / storage…), created when the form is saved
  const [variantAttrsChoice, setVariantAttrs] = useState<string[] | null>(null)
  const [versionRows, setVersionRows] = useState<VersionRow[]>([])
  const [showVersionErrors, setShowVersionErrors] = useState(false)

  useEffect(() => {
    if (existing.data) {
      const p = existing.data
      const images = [...(p.images || [])]
        .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)))
        .map(({ url, publicId }) => ({ url, publicId }))
      const brandName =
        typeof p.brand === 'string' ? '' : (p.brand as Brand)?.name || ''
      const nextForm = {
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
      initialFormRef.current = JSON.stringify(nextForm)
      setForm(nextForm)
      setPendingSpecs(Object.entries(p.specs || {}).map(([k, v]) => [k, String(v)]))
      setSpecOverride(isTemplateId(p.specTemplate) ? p.specTemplate! : '')
      setSpecs(null)
      initialSpecsRef.current = null
      setVariantAttrs(null)
      setVersionRows([])
      setShowVersionErrors(false)
    }
  }, [existing.data])

  const categoryList = categories.data ?? []
  const populatedCategory =
    existing.data && typeof existing.data.category === 'object' ? (existing.data.category as Category) : null
  const selectedCategory =
    categoryList.find((c) => c._id === form.category) ??
    (populatedCategory?._id === form.category ? populatedCategory : null)
  const autoTemplate = templateForCategory(selectedCategory, categoryList)
  // Setups the product shows on while none is ticked (by its category)
  const autoSetups = setupsFor(
    { name: form.name, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean), specs: specs ? draftToSpecs(specs) : {} },
    selectedCategory?.slug
  )
  // Wait for the category list so the type does not flip once it arrives
  const categoriesReady = Boolean(categories.data) || categories.isError
  const specTemplate = specOverride || (form.category && categoriesReady ? autoTemplate : null)

  // Place saved specs into the current template; on a type change, carry every value over
  useEffect(() => {
    if (!specTemplate) return
    if (pendingSpecs) {
      // Keep anything typed before a category was chosen
      const next = distribute([...pendingSpecs, ...(specs ? draftEntries(specs) : [])], specTemplate)
      setSpecs(next)
      setPendingSpecs(null)
      if (initialSpecsRef.current === null) {
        initialSpecsRef.current = JSON.stringify({ specs: draftToSpecs(next), type: specOverride })
      }
    } else if (specs && specs.template !== specTemplate) {
      setSpecs(distribute(draftEntries(specs), specTemplate))
    }
  }, [specTemplate, specs, pendingSpecs, specOverride])

  const savedVariantAttrs = (existing.data?.variantAttributes ?? []).filter((k) => SPEC_FIELDS[k])
  const variantAttrs =
    variantAttrsChoice ??
    (savedVariantAttrs.length
      ? savedVariantAttrs
      : specs
        ? defaultVariantOptions(variantableFields(specs.template))
        : [])
  const versionErrors = useMemo(
    () => (showVersionErrors ? validateVersionRows(versionRows, variantAttrs, specs?.values ?? {}) : {}),
    [showVersionErrors, versionRows, variantAttrs, specs]
  )

  const specErrors = useMemo(
    () => (showSpecErrors && specs ? validateDraft(specs) : {}),
    [showSpecErrors, specs]
  )

  const locationOptions = Array.from(
    new Set(
      [...(adminSettings.data?.inventoryLocations || []), form.inventoryLocation.trim()].filter(
        Boolean
      )
    )
  )

  const specsSnapshot = JSON.stringify({ specs: specs ? draftToSpecs(specs) : {}, type: specOverride })
  const isDirty =
    JSON.stringify(form) !== initialFormRef.current ||
    (initialSpecsRef.current !== null && specsSnapshot !== initialSpecsRef.current) ||
    versionRows.length > 0 ||
    variantAttrsChoice !== null
  const costNumber =
    form.costPrice.trim() !== '' && Number.isFinite(Number(form.costPrice))
      ? Number(form.costPrice)
      : null
  const salePrice = Number(form.price)

  // Unsaved changes: closing the tab or clicking a menu link asks first
  useUnsavedGuard(isDirty)

  const save = useMutation({
    mutationFn: async () => {
      const brandId = await resolveBrandId(form.brand)
      const payload = {
        name: form.name,
        sku: form.sku.trim() || autoSku(form.name),
        description: form.description,
        shortDescription: form.shortDescription || undefined,
        // Always sent (empty = the main text in that language), so a text can be removed
        translations: form.translations,
        category: form.category,
        brand: brandId,
        price: Number(form.price),
        compareAtPrice:
          form.compareAtPrice && form.compareAtPrice > Number(form.price)
            ? Number(form.compareAtPrice)
            : undefined,
        costPrice: form.costPrice.trim() === '' ? null : Number(form.costPrice),
        deposit:
          form.depositType !== 'none' && Number(form.depositValue) > 0
            ? { type: form.depositType, value: Number(form.depositValue) }
            : null,
        // Stock only changes through the inventory ledger once a product exists;
        // on create it is recorded as the opening movement.
        ...(isEdit ? {} : { stock: Number(form.stock) }),
        condition: form.condition,
        conditionNote: form.condition === 'new' ? '' : form.conditionNote.trim(),
        serialTracking: form.serialTracking,
        inventoryLocation: form.inventoryLocation.trim(),
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        setups: SETUP_IDS.filter((s) => form.setups.includes(s)),
        isFeatured: form.isFeatured,
        isCarousel: form.isCarousel,
        isActive: form.isActive,
        recommended: form.recommended.map((r) => r._id),
        recommendedOnly: form.recommendedOnly,
        recommendedHidden: form.recommendedHidden.map((r) => r._id),
        // Full set of specs (empty ones left out); not sent until the spec fields are ready
        ...(specs ? { specs: draftToSpecs(specs) } : {}),
        specTemplate: specOverride,
        // Variants: keep the option summary ("16 GB · 512 GB") in step with the specs
        ...(specs && existing.data?.variantGroup
          ? { variantLabel: variantLabel(draftToSpecs(specs), specs.template, variantAttrs) }
          : {}),
        images: form.images.map((img, i) => ({
          url: img.url,
          publicId: img.publicId,
          alt: form.name,
          isPrimary: i === 0,
        })),
      }
      const res = isEdit
        ? await adminApi.products.update(id!, payload)
        : await adminApi.products.create(payload)
      const savedId = res.data.data?._id || id

      // Versions: create the new ones, or save changed options for an existing group
      let versionError: string | null = null
      if (savedId && specs && versionRows.length) {
        const result = await createVersions({
          productId: savedId,
          mainSpecs: draftToSpecs(specs),
          templateId: specs.template,
          attributes: variantAttrs,
          rows: versionRows,
          existing: existing.data?.variants ?? [],
          isActive: form.isActive,
        })
        if (result.error) {
          versionError = result.created
            ? tr('pe.versionsPartial', { done: result.created, total: versionRows.length, error: result.error })
            : tr('pe.versionsFailed', { error: result.error })
        }
      } else if (savedId && specs && existing.data?.variantGroup && variantAttrs.join() !== savedVariantAttrs.join()) {
        const labels = Object.fromEntries(
          (existing.data.variants ?? []).map((v) => [
            v._id,
            variantLabel(v._id === savedId ? draftToSpecs(specs) : v.specs, specs.template, variantAttrs),
          ])
        )
        await adminApi.products.updateVariants(savedId, { attributes: variantAttrs, labels })
      }
      return { savedId, versionError }
    },
    onSuccess: ({ savedId, versionError }) => {
      qc.invalidateQueries({ queryKey: ['admin-products'] })
      qc.invalidateQueries({ queryKey: ['brands'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['admin-settings'] })
      qc.invalidateQueries({ queryKey: ['hero-product'] })
      qc.invalidateQueries({ queryKey: ['hero-auto-products'] })
      qc.invalidateQueries({ queryKey: ['admin-product'] })
      qc.invalidateQueries({ queryKey: ['admin-inventory'] })
      if (versionError) {
        // The product itself is saved; stay on it so the remaining versions can be fixed
        toast(`${isEdit ? tr('pe.updated') : tr('pe.created')}. ${versionError}`, 'error')
        if (savedId) navigate(`/admin/products/${savedId}/edit`)
        return
      }
      toast(
        versionRows.length
          ? tr(versionRows.length === 1 ? 'pe.savedWithVersion.one' : 'pe.savedWithVersion.many', {
              what: isEdit ? tr('pe.updated') : tr('pe.created'),
              count: versionRows.length,
            })
          : isEdit
            ? tr('pe.updated')
            : tr('pe.created'),
        'success'
      )
      // A new product: the list opens its placement window (where it shows on the site, and why not)
      navigate('/admin/products', isEdit || !savedId ? undefined : { state: { placeNew: savedId } })
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  })

  const room = MAX_IMAGES - form.images.length

  const onUpload = async (fileList: FileList) => {
    const all = Array.from(fileList)
    const files = all.slice(0, room)
    if (fileRef.current) fileRef.current.value = ''
    if (!files.length) {
      toast(tr('pe.maxPhotos', { max: MAX_IMAGES }), 'error')
      return
    }
    if (all.length > files.length) {
      toast(tr('pe.firstPhotosOnly', { count: files.length, max: MAX_IMAGES }), 'info')
    }
    let added = 0
    setUploading({ done: 0, total: files.length })
    for (const [i, file] of files.entries()) {
      try {
        const { blob, filename } = await prepareImageForUpload(file)
        const res = await uploadApi.image(blob, filename)
        const { url, publicId } = res.data.data
        setForm((f) => ({ ...f, images: [...f.images, { url, publicId }].slice(0, MAX_IMAGES) }))
        added += 1
      } catch (e) {
        toast(`${file.name}: ${getErrorMessage(e)}`, 'error')
      }
      setUploading({ done: i + 1, total: files.length })
    }
    setUploading(null)
    if (added) toast(added === 1 ? tr('pe.photoAdded') : tr('pe.photosAdded', { count: added }), 'success')
  }

  const addImageUrl = (raw: string) => {
    const url = raw.trim()
    if (!url) return
    if (!/^https?:\/\//i.test(url)) {
      toast(tr('pe.pasteFullUrl'), 'error')
      return
    }
    if (room <= 0) {
      toast(tr('pe.maxPhotos', { max: MAX_IMAGES }), 'error')
      return
    }
    if (form.images.some((img) => img.url === url)) {
      toast(tr('pe.photoAlready'), 'info')
      return
    }
    setForm((f) => ({ ...f, images: [...f.images, { url }] }))
    setUrlDraft('')
  }

  const removeImage = (index: number) =>
    setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== index) }))

  const moveImage = (index: number, to: number) =>
    setForm((f) => {
      if (to < 0 || to >= f.images.length) return f
      const images = [...f.images]
      const [item] = images.splice(index, 1)
      images.splice(to, 0, item)
      return { ...f, images }
    })

  if (isEdit && existing.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" />
      </div>
    )
  }

  if (isEdit && existing.isError) {
    return <QueryErrorState onRetry={() => existing.refetch()} />
  }

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 space-y-4 sm:space-y-6">
      <div className="min-w-0">
        <h1 className="font-display text-lg font-semibold sm:text-2xl">
          {isEdit ? tr('pe.editTitle') : tr('pe.newTitle')}
        </h1>
        <Link to="/admin/products" className="text-sm text-[var(--brand-text)]">
          {tr('pe.back')}
        </Link>
      </div>

      <FormJumpBar hasVersions={Boolean(specs)} />

      <form
        className="grid min-w-0 gap-4 overflow-clip rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:grid-cols-2 sm:rounded-2xl sm:p-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (!form.name.trim() || form.name.trim().length < 2) {
            toast(tr('pe.err.name'), 'error')
            return
          }
          if (form.sku.trim() && form.sku.trim().length < 2) {
            toast(tr('pe.err.sku'), 'error')
            return
          }
          if (!form.category) {
            toast(tr('pe.err.category'), 'error')
            return
          }
          if (!form.brand.trim()) {
            toast(tr('pe.err.brand'), 'error')
            return
          }
          if (Number.isNaN(form.price) || form.price < 0) {
            toast(tr('pe.err.price'), 'error')
            return
          }
          if (!isEdit && (!Number.isInteger(Number(form.stock)) || form.stock < 0)) {
            toast(tr('pe.err.stock'), 'error')
            return
          }
          if (specs && Object.keys(validateDraft(specs)).length) {
            setShowSpecErrors(true)
            toast(tr('pe.err.specs'), 'error')
            return
          }
          if (versionRows.length) {
            const mainMissing = variantAttrs.filter((k) => !(specs?.values[k] ?? '').trim())
            if (!variantAttrs.length) {
              toast(tr('pe.err.versionAttrs'), 'error')
              return
            }
            if (mainMissing.length) {
              toast(tr('pe.err.mainMissing', { fields: mainMissing.map((k) => SPEC_FIELDS[k].label[currentAdminLang()]).join(', ') }), 'error')
              return
            }
            if (Object.keys(validateVersionRows(versionRows, variantAttrs, specs?.values ?? {})).length) {
              setShowVersionErrors(true)
              toast(tr('pe.err.versions'), 'error')
              return
            }
          }
          if (isEdit && !specs) {
            toast(tr('pe.err.specsLoading'), 'error')
            return
          }
          save.mutate()
        }}
      >
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 p-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium">{tr('pe.status')}</p>
            <p className="text-xs text-[var(--fg-muted)]">
              {tr('pe.statusHint')}
            </p>
          </div>
          <div role="radiogroup" aria-label={tr('pe.statusAria')} className="inline-flex shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5">
            {[
              { value: true, label: tr('pe.active') },
              { value: false, label: tr('pe.inactive') },
            ].map((o) => (
              <button
                key={String(o.value)}
                type="button"
                role="radio"
                aria-checked={form.isActive === o.value}
                onClick={() => setForm({ ...form, isActive: o.value })}
                className={cn(
                  'h-8 rounded-full px-4 text-sm font-medium transition',
                  form.isActive === o.value
                    ? o.value
                      ? 'bg-[var(--success)] text-white'
                      : 'bg-[var(--fg)] text-[var(--bg)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <FormSection id="pf-basics" title={tr('pe.sec.basics')} />
        <div className="sm:col-span-2">
          <Input
            label={tr('pe.name')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={tr('pe.namePh')}
            required
          />
          <NameTip name={form.name} brand={form.brand} />
        </div>
        <Select
          label={tr('pe.category')}
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
          required
          placeholder={tr('pe.categoryPh')}
          // Each main category followed by its sub-categories, so "Laptops › Gaming laptops" is easy to find
          options={withSubCategories(mainCategories(categoryList), categoryList).map((c) => {
            const parentId = typeof c.parent === 'string' ? c.parent : c.parent?._id
            const parent = parentId ? categoryList.find((x) => x._id === parentId) : null
            return { value: c._id, label: parent ? `${parent.name} › ${c.name}` : c.name }
          })}
        />
        {/* A main category that has sub-categories: suggest the right one (the shop shows sub-categories with products) */}
        {(() => {
          const chosen = categoryList.find((c) => c._id === form.category)
          const subs = chosen && !chosen.parent ? childrenOf(categoryList, chosen._id) : []
          return subs.length ? (
            <p className="-mt-2 text-xs text-[var(--fg-muted)] sm:col-span-2">
              {tr('pe.subTip')}{' '}
              {subs.map((s, i) => (
                <span key={s._id}>
                  {i ? ', ' : ''}
                  <button type="button" onClick={() => setForm((f) => ({ ...f, category: s._id }))} className="font-semibold text-[var(--brand-text)] hover:underline">
                    {s.name}
                  </button>
                </span>
              ))}
              .
            </p>
          ) : null
        })()}
        <Input
          label={tr('pe.brand')}
          value={form.brand}
          onChange={(e) => setForm({ ...form, brand: e.target.value })}
          placeholder={tr('pe.brandPh')}
          required
        />
        <Select
          label={tr('pe.condition')}
          value={form.condition}
          onChange={(e) => setForm({ ...form, condition: e.target.value as ProductCondition })}
          options={[
            { value: 'new', label: tr('pe.cond.new') },
            { value: 'refurbished', label: tr('pe.cond.refurbished') },
            { value: 'used', label: tr('pe.cond.used') },
          ]}
        />
        {form.condition !== 'new' ? (
          <div className="sm:col-span-2 space-y-1.5">
            <Textarea
              label={tr('pe.condNote')}
              rows={3}
              maxLength={500}
              value={form.conditionNote}
              onChange={(e) => setForm({ ...form, conditionNote: e.target.value })}
              placeholder={tr('pe.condNotePh')}
            />
            <p className="flex justify-between gap-3 text-xs text-[var(--fg-muted)]">
              <span>{tr('pe.condNoteHint')}</span>
              <span className="shrink-0 tabular-nums">{form.conditionNote.length}/500</span>
            </p>
          </div>
        ) : null}
        <FormSection id="pf-pricing" title={tr('pe.sec.pricing')} />
        <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
          <Input
            label={tr('pe.salePrice')}
            type="number"
            min={0}
            step="0.01"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
            required
          />
          <Input
            label={tr('pe.originalPrice')}
            type="number"
            min={0}
            step="0.01"
            value={form.compareAtPrice || ''}
            onChange={(e) =>
              setForm({
                ...form,
                compareAtPrice: e.target.value === '' ? 0 : Number(e.target.value),
              })
            }
            placeholder={tr('pe.originalPh')}
          />
          <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
            {tr('pe.priceHint')}{' '}
            <span className="font-medium text-[var(--fg)]" dir="ltr">1500 DH</span>{' '}
            <span className="line-through" dir="ltr">1800 DH</span> {tr('pe.priceHintBadge')}
          </p>
          {form.compareAtPrice > 0 && form.compareAtPrice > form.price ? (
            <div className="sm:col-span-2 flex flex-wrap items-baseline gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 px-4 py-3">
              <span className="text-xs text-[var(--fg-muted)]">{tr('pe.customerPreview')}</span>
              <span className="font-display text-lg font-semibold">
                {Number(form.price).toLocaleString('fr-MA')} DH
              </span>
              <span className="text-sm text-[var(--fg-muted)] line-through">
                {Number(form.compareAtPrice).toLocaleString('fr-MA')} DH
              </span>
              <span className="rounded-full bg-[var(--fg)] px-2 py-0.5 text-[11px] font-bold text-[var(--bg)]">
                −{Math.round((1 - form.price / form.compareAtPrice) * 100)}%
              </span>
            </div>
          ) : null}
        </div>
        {isEdit ? (
          <div className="flex min-w-0 flex-col gap-1.5 text-sm">
            <span className="font-medium text-[var(--fg)]">{tr('pe.stock')}</span>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/40 px-3.5 py-2">
              <span>
                {tr('pe.inStock')} <span className="font-semibold tabular-nums">{form.stock}</span>
              </span>
              <Link
                to={`/admin/inventory/products/${id}`}
                className="font-medium text-[var(--brand-text)] hover:underline"
              >
                {tr('pe.manageStock')} <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="min-w-0 space-y-1.5">
            <Input
              label={tr('pe.openingStock')}
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
              required
            />
            <p className="text-xs text-[var(--fg-muted)]">
              {tr('pe.openingStockHint')}
            </p>
          </div>
        )}
        <FormSection id="pf-photos" title={tr('pe.sec.photos')} />
        <div className="sm:col-span-2 space-y-3">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-medium">{tr('pe.productPhotos')}</p>
              <span className="text-xs tabular-nums text-[var(--fg-muted)]">
                {form.images.length}/{MAX_IMAGES}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              {tr('pe.photosHint')}
            </p>
          </div>

          {form.images.length || uploading ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {form.images.map((img, i) => (
                <li
                  key={img.url}
                  className="relative aspect-square overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]"
                >
                  <SafeImage
                    src={img.url}
                    alt={tr('pe.photoN', { n: i + 1 })}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {i === 0 ? (
                    <span className="absolute start-1.5 top-1.5 rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-fg)]">
                      {tr('pe.main')}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute end-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-[var(--danger)]"
                    aria-label={tr('pe.removePhoto', { n: i + 1 })}
                  >
                    <SiteIcon name="close" size={14} />
                  </button>
                  {form.images.length > 1 ? (
                    <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                      <button
                        type="button"
                        onClick={() => moveImage(i, i - 1)}
                        disabled={i === 0}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:invisible"
                        aria-label={tr('pe.movePhotoEarlier', { n: i + 1 })}
                      >
                        <SiteIcon name="chevron-left" size={14} className="rtl:rotate-180" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveImage(i, i + 1)}
                        disabled={i === form.images.length - 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:invisible"
                        aria-label={tr('pe.movePhotoLater', { n: i + 1 })}
                      >
                        <SiteIcon name="chevron-right" size={14} className="rtl:rotate-180" />
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
              {uploading
                ? Array.from({ length: uploading.total - uploading.done }).map((_, i) => (
                    <li
                      key={`uploading-${i}`}
                      className="flex aspect-square items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-muted)]/60"
                    >
                      {i === 0 ? <Spinner /> : <SiteIcon name="clock" size={16} className="text-[var(--fg-muted)]" />}
                    </li>
                  ))
                : null}
            </ul>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setImageSource('gallery')}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
                imageSource === 'gallery'
                  ? 'border-transparent bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-text)]'
                  : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--brand)]'
              )}
            >
              <SiteIcon name="package-open" size={14} />
              {tr('pe.fromGallery')}
            </button>
            <button
              type="button"
              onClick={() => setImageSource('url')}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
                imageSource === 'url'
                  ? 'border-transparent bg-[color-mix(in_srgb,var(--brand)_16%,transparent)] text-[var(--brand-text)]'
                  : 'border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--brand)]'
              )}
            >
              <SiteIcon name="external" size={14} />
              {tr('pe.pasteAddress')}
            </button>
          </div>

          {imageSource === 'gallery' ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-muted)]/40 p-5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => e.target.files?.length && onUpload(e.target.files)}
              />
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">
                    {uploading
                      ? tr('pe.uploading', { n: Math.min(uploading.done + 1, uploading.total), total: uploading.total })
                      : tr('pe.choosePhotos')}
                  </p>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    {tr('pe.choosePhotosHint')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={Boolean(uploading)}
                  disabled={room <= 0}
                  onClick={() => fileRef.current?.click()}
                >
                  <SiteIcon name="plus" size={14} />
                  {form.images.length ? tr('pe.addMorePhotos') : tr('pe.addPhotos')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <Input
                  label={tr('pe.imageUrl')}
                  placeholder={tr('pe.imageUrlPh')}
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addImageUrl(urlDraft)
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  disabled={!urlDraft.trim() || room <= 0}
                  onClick={() => addImageUrl(urlDraft)}
                >
                  <SiteIcon name="plus" size={14} />
                  {tr('pe.add')}
                </Button>
              </div>
              <p className="text-xs text-[var(--fg-muted)]">
                {tr('pe.pastedHint')} <strong className="text-[var(--fg)]">{tr('pe.fromGallery')}</strong>{tr('pe.pastedHintEnd')}
              </p>
            </div>
          )}
        </div>
        <FormAnchor id="pf-specs" />
        {specs || !specTemplate ? (
          <SpecsEditor
            draft={specs ?? { template: autoTemplate, values: {}, custom: [] }}
            onChange={setSpecs}
            override={specOverride}
            onOverride={setSpecOverride}
            autoTemplate={autoTemplate}
            hasCategory={Boolean(form.category)}
            context={{ condition: form.condition }}
            errors={specErrors}
          />
        ) : (
          <div className="flex justify-center py-6 sm:col-span-2">
            <Spinner />
          </div>
        )}
        {specs ? <FormAnchor id="pf-versions" /> : null}
        {specs && (!isEdit || existing.data) ? (
          <VariantsPanel
            product={isEdit ? (existing.data ?? null) : null}
            templateId={specs.template}
            mainValues={specs.values}
            mainPrice={Number(form.price) || 0}
            mainSku={form.sku}
            onMainValue={(k, v) => setSpecs((d) => (d ? { ...d, values: { ...d.values, [k]: v } } : d))}
            onMainPrice={(price) => setForm((f) => ({ ...f, price }))}
            mainStock={isEdit ? undefined : form.stock}
            onMainStock={isEdit ? undefined : (stock) => setForm((f) => ({ ...f, stock }))}
            attributes={variantAttrs}
            onAttributes={setVariantAttrs}
            rows={versionRows}
            onRows={setVersionRows}
            errors={versionErrors}
            dirty={isDirty}
          />
        ) : null}
        <FormSection id="pf-description" title={tr('pe.descOptional')} />
        <div className="sm:col-span-2">
          <Textarea
            label={tr('pe.shortDesc')}
            rows={2}
            placeholder={tr('pe.shortDescPh')}
            value={form.shortDescription}
            onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Textarea
            label={tr('pe.fullDesc')}
            rows={5}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        {(['fr', 'ar'] as const).map((lang) => {
          const text = form.translations[lang]
          const filled = Boolean(text.description.trim() || text.shortDescription.trim())
          const setText = (patch: Partial<typeof text>) =>
            setForm((f) => ({ ...f, translations: { ...f.translations, [lang]: { ...f.translations[lang], ...patch } } }))
          return (
            <details
              key={lang}
              open={filled}
              className="group sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 open:bg-transparent"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-sm font-semibold">
                    {lang === 'fr' ? tr('pe.frDesc') : tr('pe.arDesc')}
                    {filled ? <span className="ms-2 text-xs font-medium text-[var(--brand-text)]">✓ {tr('pe.added')}</span> : null}
                  </span>
                  <span className="block text-xs text-[var(--fg-muted)]">
                    {lang === 'fr'
                      ? tr('pe.frDescHint')
                      : tr('pe.arDescHint')}
                  </span>
                </span>
                <SiteIcon name="chevron-down" size={16} className="shrink-0 text-[var(--fg-muted)] transition group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 border-t border-[var(--border)] p-4" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
                <Textarea
                  label={lang === 'fr' ? 'Description courte' : 'وصف قصير'}
                  rows={2}
                  value={text.shortDescription}
                  onChange={(e) => setText({ shortDescription: e.target.value })}
                />
                <Textarea
                  label={lang === 'fr' ? 'Description complète' : 'الوصف الكامل'}
                  rows={5}
                  value={text.description}
                  onChange={(e) => setText({ description: e.target.value })}
                />
              </div>
            </details>
          )
        })}
        <FormAnchor id="pf-more" />
        <details className="group sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 open:bg-transparent">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-sm font-semibold">{tr('pe.moreTitle')}</span>
              <span className="block text-xs text-[var(--fg-muted)]">{tr('pe.moreDesc')}</span>
            </span>
            <SiteIcon name="chevron-down" size={16} className="shrink-0 text-[var(--fg-muted)] transition group-open:rotate-180" />
          </summary>
          <div className="grid min-w-0 gap-4 border-t border-[var(--border)] p-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
            <Input
              label="SKU"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder={tr('pe.skuPh')}
            />
              <p className="text-xs text-[var(--fg-muted)]">{tr('pe.skuHint')}</p>
            </div>
            <div className="min-w-0">
              <Input
                label={tr('pe.location')}
                list="product-inventory-locations"
                maxLength={80}
                value={form.inventoryLocation}
                onChange={(e) => setForm({ ...form, inventoryLocation: e.target.value })}
                placeholder={locationOptions.length ? tr('pe.locationPick') : tr('pe.locationPh')}
              />
              <datalist id="product-inventory-locations">
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
              <div className="sm:col-span-2 space-y-1.5">
              <div className="sm:max-w-[calc(50%-0.5rem)]">
                <Input
                  label={tr('pe.costPrice')}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  placeholder={tr('pe.costPh')}
                />
              </div>
              <p className="text-xs text-[var(--fg-muted)]">
                {tr('pe.costHint')}
              </p>
              {costNumber !== null && salePrice > 0 ? (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-[var(--fg-muted)]">
                    {tr('pe.margin')}{' '}
                    <span className="font-semibold tabular-nums text-[var(--fg)]">
                      {(((salePrice - costNumber) / salePrice) * 100).toFixed(1)}%
                    </span>{' '}
                    ({tr('pe.perUnit', { amount: (salePrice - costNumber).toLocaleString('fr-MA') })})
                  </span>
                  {costNumber >= salePrice ? (
                    <span className="font-medium text-[var(--warning)]">
                      {tr('pe.costHigher')}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
            <Select
              label={tr('pe.deposit')}
              value={form.depositType}
              onChange={(e) =>
                setForm({ ...form, depositType: e.target.value as typeof form.depositType })
              }
              options={[
                { value: 'none', label: tr('pe.depositNone') },
                { value: 'fixed', label: tr('pe.depositFixed') },
                { value: 'percent', label: tr('pe.depositPercent') },
              ]}
            />
            {form.depositType !== 'none' ? (
              <Input
                label={form.depositType === 'percent' ? tr('pe.depositPct') : tr('pe.depositPerUnit')}
                type="number"
                min={0}
                max={form.depositType === 'percent' ? 100 : undefined}
                step="0.01"
                value={form.depositValue || ''}
                onChange={(e) =>
                  setForm({ ...form, depositValue: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                required
              />
            ) : null}
            <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
              {tr('pe.depositHint')}
            </p>
          </div>
              <label className="sm:col-span-2 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.serialTracking}
                onChange={(e) => setForm({ ...form, serialTracking: e.target.checked })}
              />
              <span>
                <span className="block text-sm font-medium">{tr('pe.serial')}</span>
                <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                  {tr('pe.serialHint')}
                </span>
              </span>
            </label>
              <Input
              label={tr('pe.tags')}
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
            />
                <p className="sm:col-span-2 text-xs text-[var(--fg-muted)]">
              {tr('pe.refurbHint')}{' '}
              <Link to="/admin/inventory" className="text-[var(--brand-text)] hover:underline">
                {tr('pe.refurbLink')}
              </Link>{' '}
              {tr('pe.refurbHintEnd')}
              {canOpenSettings ? (
                <>
                  {' '}{tr('pe.locationsManaged')}{' '}
                  <Link to="/admin/inventory/settings" className="text-[var(--brand-text)] hover:underline">
                    {tr('pe.locationsLink')}
                  </Link>
                  .
                </>
              ) : null}
            </p>
            </div>
        </details>
        <FormSection id="pf-visibility" title={tr('pe.sec.visibilityFull')} />
        <SetupPreview
          draft={{
            productId: id,
            name: form.name,
            category: form.category,
            specTemplate: specTemplate || undefined,
            tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
            specs: specs ? draftToSpecs(specs) : {},
          }}
          picks={form.recommended}
          hidden={form.recommendedHidden}
          only={form.recommendedOnly}
          onPin={(p) =>
            setForm((f) => (f.recommended.some((r) => r._id === p._id) ? f : { ...f, recommended: [...f.recommended, p] }))
          }
          onHide={(p) =>
            setForm((f) =>
              f.recommendedHidden.some((r) => r._id === p._id) ? f : { ...f, recommendedHidden: [...f.recommendedHidden, p] }
            )
          }
          onUnhide={(hid) => setForm((f) => ({ ...f, recommendedHidden: f.recommendedHidden.filter((r) => r._id !== hid) }))}
        />
        <RecommendedPicker
          value={form.recommended}
          onChange={(recommended) => setForm({ ...form, recommended })}
          only={form.recommendedOnly}
          onOnlyChange={(recommendedOnly) => setForm({ ...form, recommendedOnly })}
          excludeId={id}
        />
        <div className="sm:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 p-4">
          <p className="text-sm font-medium">{tr('pe.setups')}</p>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            {tr('pe.setupsHint')}
            {autoSetups.length ? ` (${tr('pe.setupsNow', { list: autoSetups.map((s) => shopTexts.setups[s].name).join(', ') })})` : ` (${tr('pe.setupsNowNone')})`}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SETUP_IDS.map((s) => {
              const on = form.setups.includes(s)
              return (
                <label
                  key={s}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition',
                    on ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)] font-semibold' : 'border-[var(--border)] bg-[var(--bg)]'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, setups: e.target.checked ? [...f.setups, s] : f.setups.filter((x) => x !== s) }))
                    }
                  />
                  <SiteIcon name={SETUP_ICON[s]} size={14} />
                  {shopTexts.setups[s].name}
                </label>
              )
            })}
          </div>
        </div>
        <div className="sm:col-span-2 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)]/30 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isFeatured}
              onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium">{tr('pe.topFirst')}</span>
              <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                {tr('pe.topFirstHint')}
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isCarousel}
              onChange={(e) => setForm({ ...form, isCarousel: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium">{tr('pe.topThen')}</span>
              <span className="mt-0.5 block text-xs text-[var(--fg-muted)]">
                {tr('pe.topThenHint')}
              </span>
            </span>
          </label>
        </div>
        {/* Always reachable, even at the top of a long form on a phone */}
        <div className="sticky bottom-0 z-20 -mx-3 -mb-3 flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--bg-elevated)]/95 px-3 py-2.5 backdrop-blur sm:col-span-2 sm:-mx-6 sm:-mb-6 sm:px-6">
          <span className={cn('text-xs', isDirty ? 'text-[var(--warning)]' : 'text-[var(--fg-muted)]')}>
            {isDirty ? `● ${tr('pe.unsaved')}` : isEdit ? tr('pe.noChanges') : tr('pe.newTitle')}
          </span>
          <div className="flex gap-2">
            <Link to="/admin/products" className="inline-flex h-9 items-center rounded-full px-3 text-sm text-[var(--fg-muted)] hover:text-[var(--fg)]">
              {tr('pe.cancel')}
            </Link>
            <Button type="submit" size="sm" className="h-9 px-4" loading={save.isPending}>
              {isEdit ? tr('pe.saveChanges') : tr('pe.createProduct')}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
