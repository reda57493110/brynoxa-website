import { Fragment, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { categoriesApi } from '@/api/categoriesApi'
import { uploadApi } from '@/api/uploadApi'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { SPEC_TEMPLATES, getTemplate, isTemplateId, templateForCategory } from '@/lib/specs'
import { BUILT_IN_CATEGORY_PHOTOS, categoryPhoto } from '@/lib/categoryPhoto'
import { prepareImageForUpload } from '@/lib/prepareImage'
import { categoryTree, childrenOf, mainCategories, parentIdOf } from '@/lib/categoryTree'
import { canonicalCategorySlug } from '@/lib/categorySlug'
import { toast } from '@/store/toastStore'
import { cn } from '@/lib/cn'
import type { Category } from '@/types'
import { SettingsCard } from './SettingsUi'
import { useReportDirty } from './dirty'
import { useAdminLangStore, useAdminT } from '@/store/adminLangStore'

/** Uploads one photo (made safe for the server first) and returns its address. */
async function uploadPhoto(file: File) {
  const { blob, filename } = await prepareImageForUpload(file)
  return (await uploadApi.image(blob, filename)).data.data.url
}

/**
 * The category photo as the home page shows it: fills a rounded tile edge to edge. Click (or the
 * button) to pick a photo; "Built-in photo" goes back to the store's own photo when there is one.
 */
function CategoryPhotoPicker({
  photo,
  custom,
  hasBuiltIn,
  uploading,
  onPick,
  onReset,
  className,
}: {
  photo?: string
  custom: boolean
  hasBuiltIn: boolean
  uploading: boolean
  onPick: (file: File) => void
  onReset?: () => void
  className?: string
}) {
  const tr = useAdminT()
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="group relative aspect-[16/10] w-full overflow-hidden rounded-[1.35rem] border border-[var(--border)] bg-[var(--bg-muted)] text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
        aria-label={photo ? tr('set.cat.changePhoto') : tr('set.cat.addPhoto')}
      >
        {photo ? (
          <img src={photo} alt="" className="absolute inset-0 h-full w-full rounded-[calc(1.35rem-1px)] object-cover" />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-xs text-[var(--fg-muted)]">
            <SiteIcon name="plus" size={18} />
            {tr('set.cat.addPhoto')}
          </span>
        )}
        <span
          className={cn(
            'absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100',
            uploading && 'opacity-100'
          )}
        >
          {uploading ? <Spinner /> : photo ? tr('set.cat.changePhoto') : tr('set.cat.addPhoto')}
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onPick(file)
        }}
      />
      {custom && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="self-start text-[11px] text-[var(--fg-muted)] underline-offset-2 hover:text-[var(--danger)] hover:underline"
        >
          {hasBuiltIn ? tr('set.cat.builtInPhoto') : tr('set.cat.removePhoto')}
        </button>
      ) : null}
    </div>
  )
}

/**
 * Catalog categories: add (with photo, inside a main category or not), photo, place, show/hide,
 * spec type and delete. Saved right away. Two levels: Components › RAM, Storage…
 */
export function CategoriesSettings() {
  const tr = useAdminT()
  const lang = useAdminLangStore((s) => s.lang)
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [parent, setParent] = useState('')
  const [newPhoto, setNewPhoto] = useState('')
  const [newUploading, setNewUploading] = useState(false)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  useReportDirty('categories', Boolean(name.trim() || description.trim() || newPhoto))

  const categories = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => (await categoriesApi.list(true)).data.data as Category[],
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['categories'] })

  const create = useMutation({
    mutationFn: () =>
      adminApi.categories.create({
        name: name.trim(),
        description: description.trim() || undefined,
        image: newPhoto || undefined,
        parent: parent || null,
      }),
    onSuccess: () => {
      refresh()
      setName('')
      setDescription('')
      setParent('')
      setNewPhoto('')
      toast.success(tr('set.cat.added'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const update = useMutation({
    mutationFn: (v: { id: string; patch: Partial<Category> }) => adminApi.categories.update(v.id, v.patch),
    onSuccess: () => {
      refresh()
      toast.success(tr('set.cat.updated'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  // The suggested sub-categories missing under the main ones (Components › RAM, Storage…)
  const suggested = useMutation({
    mutationFn: async () => (await adminApi.categories.addSuggested()).data.data,
    onSuccess: (r) => {
      refresh()
      toast.success(
        r.created || r.moved
          ? [r.created ? tr('set.cat.sugAdded', { count: r.created }) : '', r.moved ? tr('set.cat.sugMoved', { count: r.moved }) : ''].filter(Boolean).join(', ')
          : tr('set.cat.sugNone')
      )
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.categories.remove(id),
    onSuccess: () => {
      refresh()
      qc.invalidateQueries({ queryKey: ['products'] })
      setDeleting(null)
      toast.success(tr('set.cat.deleted'))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })

  const pickNewPhoto = async (file: File) => {
    setNewUploading(true)
    try {
      setNewPhoto(await uploadPhoto(file))
    } catch (e) {
      toast.error(getErrorMessage(e))
    }
    setNewUploading(false)
  }

  const changePhoto = async (c: Category, file: File) => {
    setUploadingId(c._id)
    let image = ''
    try {
      image = await uploadPhoto(file)
    } catch (e) {
      toast.error(getErrorMessage(e))
    }
    setUploadingId(null)
    if (image) update.mutate({ id: c._id, patch: { image } })
  }

  const list = categories.data ?? []
  const mains = mainCategories(list)
  const tree = categoryTree(list)
  const pending = (id: string) => (update.isPending && update.variables?.id === id) || uploadingId === id
  const deletingCount = deleting?.productCount ?? 0

  return (
    <SettingsCard
      title={tr('set.cat.title')}
      description={tr('set.cat.desc')}
    >
      <form
        className="grid gap-4 rounded-xl border border-[var(--border)] p-3 sm:grid-cols-[13rem_1fr] sm:p-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim().length >= 2 && !newUploading) create.mutate()
        }}
      >
        <CategoryPhotoPicker
          className="w-full max-w-[15rem] sm:max-w-none"
          photo={newPhoto || undefined}
          custom={Boolean(newPhoto)}
          hasBuiltIn={false}
          uploading={newUploading}
          onPick={pickNewPhoto}
          onReset={() => setNewPhoto('')}
        />
        <div className="flex min-w-0 flex-col gap-3">
          <Input label={tr('set.cat.new')} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('set.cat.newPh')} maxLength={60} />
          <Input label={tr('set.cat.descOpt')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{tr('set.cat.inside')}</span>
            <select
              value={parent}
              onChange={(e) => setParent(e.target.value)}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] px-3 text-sm"
            >
              <option value="">{tr('set.cat.mainOwn')}</option>
              {mains.map((m) => (
                <option key={m._id} value={m._id}>
                  {tr('set.cat.insideOf', { name: m.name })}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" className="self-start" loading={create.isPending} disabled={name.trim().length < 2 || newUploading}>
            <SiteIcon name="plus" size={14} /> {tr('set.cat.add')}
          </Button>
        </div>
      </form>

      {categories.isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : categories.isError ? (
        <QueryErrorState onRetry={() => categories.refetch()} />
      ) : list.length ? (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
          {tree.map(({ category: c, depth }, index) => {
            const count = c.productCount ?? 0
            const hasChildren = childrenOf(list, c._id).length > 0
            // After a main category's last sub-category: a row to add one more inside it
            const mainId = depth === 0 ? c._id : parentIdOf(c)
            const next = tree[index + 1]
            const endOfGroup = mainId && (!next || next.depth === 0)
            const main = mainId ? list.find((x) => x._id === mainId) : undefined
            return (
              <Fragment key={c._id}>
              <li
                key={c._id}
                className={cn(
                  'flex min-w-0 flex-col gap-2.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3',
                  depth === 1 && 'bg-[var(--bg-muted)]/40 ps-6 sm:ps-10',
                  pending(c._id) && 'opacity-60'
                )}
              >
                {/* Phones: photo + name on one line, the controls below */}
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <CategoryPhotoPicker
                    className="w-24 shrink-0 sm:w-28"
                    // A sub-category without its own photo shows its main category's photo
                    photo={categoryPhoto(c, list)}
                    custom={Boolean(c.image)}
                    hasBuiltIn={Boolean(BUILT_IN_CATEGORY_PHOTOS[canonicalCategorySlug(c.slug)] || (!c.image && categoryPhoto(c, list)))}
                    uploading={uploadingId === c._id}
                    onPick={(file) => changePhoto(c, file)}
                    onReset={() => update.mutate({ id: c._id, patch: { image: '' } })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {depth === 1 ? <span className="me-1 text-[var(--fg-muted)]" aria-hidden="true">↳</span> : null}
                      {c.name}
                      {!c.isActive ? <span className="ms-2 text-xs font-normal text-[var(--fg-muted)]">{tr('set.cat.hidden')}</span> : null}
                    </p>
                    <p className="truncate text-[11px] text-[var(--fg-muted)]">
                      /{c.slug} · {tr(count === 1 ? 'set.br.products.one' : 'set.br.products.many', { count })}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={tr('set.cat.whereIs', { name: c.name })}
                    title={hasChildren ? tr('set.cat.hasSubs') : tr('set.cat.mainOrIn')}
                    value={parentIdOf(c) ?? ''}
                    disabled={pending(c._id) || hasChildren}
                    onChange={(e) => update.mutate({ id: c._id, patch: { parent: e.target.value || null } })}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2 text-xs sm:max-w-[10rem] sm:flex-none"
                  >
                    <option value="">{tr('set.cat.main')}</option>
                    {mains
                      .filter((m) => m._id !== c._id)
                      .map((m) => (
                        <option key={m._id} value={m._id}>
                          {tr('set.cat.in', { name: m.name })}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label={tr('set.cat.specFor', { name: c.name })}
                    value={isTemplateId(c.specTemplate) ? c.specTemplate : ''}
                    disabled={pending(c._id)}
                    onChange={(e) =>
                      update.mutate({
                        id: c._id,
                        patch: { specTemplate: e.target.value },
                      })
                    }
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2 text-xs sm:max-w-[11rem] sm:flex-none"
                  >
                    <option value="">{tr('set.cat.auto', { name: getTemplate(templateForCategory({ ...c, specTemplate: undefined }, list)).label[lang] })}</option>
                    {SPEC_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label[lang]}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending(c._id)}
                    onClick={() =>
                      update.mutate({
                        id: c._id,
                        patch: { isActive: !c.isActive },
                      })
                    }
                  >
                    {c.isActive ? tr('set.br.hide') : tr('set.br.show')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleting(c)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
                    aria-label={tr('set.br.deleteOf', { name: c.name })}
                  >
                    <SiteIcon name="trash" size={14} />
                  </button>
                </div>
              </li>
              {endOfGroup && main ? <AddSubRow main={main} onAdded={refresh} /> : null}
              </Fragment>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-[var(--fg-muted)]">{tr('set.cat.none')}</p>
      )}
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" className="shrink-0" loading={suggested.isPending} onClick={() => suggested.mutate()}>
          <SiteIcon name="plus" size={13} /> {tr('set.cat.addSuggested')}
        </Button>
      </div>

      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title={tr('set.br.delTitle', { name: deleting?.name ?? '' })} size="sm">
        <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
          {deletingCount
            ? tr(deletingCount === 1 ? 'set.cat.delProducts.one' : 'set.cat.delProducts.many', { count: deletingCount })
            : tr('set.cat.cannotUndo')}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setDeleting(null)}>
            {tr('set.cat.cancel')}
          </Button>
          <Button type="button" variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting._id)}>
            {tr('set.br.delete')}
          </Button>
        </div>
      </Modal>
    </SettingsCard>
  )
}

/** Row under each main category: add a sub-category inside it (name, then Add). */
function AddSubRow({ main, onAdded }: { main: Category; onAdded: () => void }) {
  const tr = useAdminT()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const add = useMutation({
    mutationFn: () => adminApi.categories.create({ name: name.trim(), parent: main._id }),
    onSuccess: () => {
      onAdded()
      setName('')
      setOpen(false)
      toast.success(tr('set.cat.subAdded', { name: main.name }))
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
  return (
    <li className="bg-[var(--bg-muted)]/40 px-3 py-2 ps-6 sm:ps-10">
      {open ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim().length >= 2) add.mutate()
          }}
        >
          <input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr('set.cat.newSub', { name: main.name })}
            aria-label={tr('set.cat.newSub', { name: main.name })}
            className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 text-sm outline-none ring-brand sm:max-w-sm"
          />
          <Button type="submit" size="sm" loading={add.isPending} disabled={name.trim().length < 2}>
            {tr('set.br.add')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
            {tr('set.cat.cancel')}
          </Button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-text)] hover:underline"
        >
          <SiteIcon name="plus" size={14} /> {tr('set.cat.addSub', { name: main.name })}
        </button>
      )}
    </li>
  )
}
