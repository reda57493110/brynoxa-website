import { Button } from './Button'
import { Modal } from './Modal'
import { useT } from '@/hooks/useT'
import { adminDialogText } from '@/lib/dialogText'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
  loading = false,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onClose: () => void
  onConfirm: () => void
  loading?: boolean
}) {
  // In the reader's language: the admin's when in the admin, otherwise the shop's
  const t = useT()
  const words = adminDialogText() ?? { cancel: t('ui.cancel'), confirm: t('ui.confirm') }
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm leading-relaxed text-[var(--fg-muted)]">{description}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {words.cancel}
        </Button>
        <Button type="button" variant="danger" loading={loading} onClick={onConfirm}>
          {confirmLabel ?? words.confirm}
        </Button>
      </div>
    </Modal>
  )
}
