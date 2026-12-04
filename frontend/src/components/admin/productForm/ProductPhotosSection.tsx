/** Admin product form (pages/admin/ProductForm.tsx): the product photos — upload from the gallery or paste an address, reorder, remove (up to 8, the first is the main one). */
import { useRef, useState } from 'react'
import { uploadApi } from '@/api/uploadApi'
import { prepareImageForUpload } from '@/lib/prepareImage'
import { getErrorMessage } from '@/api/client'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteIcon } from '@/components/ui/SiteIcon'
import { useToastStore } from '@/store/toastStore'
import { useAdminT } from '@/store/adminLangStore'
import { cn } from '@/lib/cn'
import { FormSection } from './ProductFormNav'
import type { FormImage, SetProductForm } from './productFormData'

type ImageSource = 'gallery' | 'url'

const MAX_IMAGES = 8

export function ProductPhotosSection({ images, setForm }: { images: FormImage[]; setForm: SetProductForm }) {
  const toast = useToastStore((s) => s.push)
  const tr = useAdminT()
  const fileRef = useRef<HTMLInputElement>(null)
  const [imageSource, setImageSource] = useState<ImageSource>('gallery')
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const [urlDraft, setUrlDraft] = useState('')

  const room = MAX_IMAGES - images.length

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
    if (images.some((img) => img.url === url)) {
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

  return (
    <>
        <FormSection id="pf-photos" title={tr('pe.sec.photos')} />
        <div className="sm:col-span-2 space-y-3">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-medium">{tr('pe.productPhotos')}</p>
              <span className="text-xs tabular-nums text-[var(--fg-muted)]">
                {images.length}/{MAX_IMAGES}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              {tr('pe.photosHint')}
            </p>
          </div>

          {images.length || uploading ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {images.map((img, i) => (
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
                  {images.length > 1 ? (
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
                        disabled={i === images.length - 1}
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
                  {images.length ? tr('pe.addMorePhotos') : tr('pe.addPhotos')}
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
    </>
  )
}
