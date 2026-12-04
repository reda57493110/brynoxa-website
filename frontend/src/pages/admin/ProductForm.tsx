import { useEffect, useMemo, useRef, useState } from 'react'
import { hasPermission } from '@/lib/permissions'
import { useAuthStore } from '@/store/authStore'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { categoriesApi } from '@/api/categoriesApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { useToastStore } from '@/store/toastStore'
import { cn } from '@/lib/cn'
import { SETUP_IDS, setupsFor } from '@/lib/setups'
import type { Category } from '@/types'
import { SpecsEditor } from '@/components/admin/SpecsEditor'
import { VariantsPanel, defaultVariantOptions } from '@/components/admin/VariantsPanel'
import { createVersions, validateVersionRows, type VersionRow } from '@/components/admin/VariantRows'
import { variantLabel, variantableFields } from '@/lib/variants'
import { SPEC_FIELDS } from '@/lib/specs'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { useAdminT } from '@/store/adminLangStore'
import { currentAdminLang } from '@/i18n/admin'
import {
  distribute,
  draftEntries,
  draftToSpecs,
  isTemplateId,
  templateForCategory,
  validateDraft,
  type SpecDraft,
} from '@/lib/specs'
import { FormAnchor, FormJumpBar } from '@/components/admin/productForm/ProductFormNav'
import {
  EMPTY_PRODUCT_FORM,
  autoSku,
  formFromProduct,
  resolveBrandId,
  type ProductFormState,
} from '@/components/admin/productForm/productFormData'
import { ProductBasicsSection } from '@/components/admin/productForm/ProductBasicsSection'
import { ProductPricingSection } from '@/components/admin/productForm/ProductPricingSection'
import { ProductPhotosSection } from '@/components/admin/productForm/ProductPhotosSection'
import { ProductDescriptionSection } from '@/components/admin/productForm/ProductDescriptionSection'
import { ProductMoreSection } from '@/components/admin/productForm/ProductMoreSection'
import { ProductVisibilitySection } from '@/components/admin/productForm/ProductVisibilitySection'

export function ProductForm() {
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

  const [form, setForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM)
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
      const nextForm = formFromProduct(p)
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
        <ProductBasicsSection form={form} setForm={setForm} categoryList={categoryList} />
        <ProductPricingSection form={form} setForm={setForm} isEdit={isEdit} id={id} />
        <ProductPhotosSection images={form.images} setForm={setForm} />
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
        <ProductDescriptionSection form={form} setForm={setForm} />
        <ProductMoreSection
          form={form}
          setForm={setForm}
          locationOptions={locationOptions}
          costNumber={costNumber}
          salePrice={salePrice}
          canOpenSettings={canOpenSettings}
        />
        <ProductVisibilitySection
          form={form}
          setForm={setForm}
          id={id}
          specTemplate={specTemplate}
          specs={specs ? draftToSpecs(specs) : {}}
          autoSetups={autoSetups}
        />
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
