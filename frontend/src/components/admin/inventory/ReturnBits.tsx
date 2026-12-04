import { Badge } from '@/components/ui/Badge'
import { useAdminT } from '@/store/adminLangStore'
import type { CustomerReturn } from '@/types'

export function ReturnStatusBadge({ status }: { status: CustomerReturn['status'] }) {
  const tr = useAdminT()
  return status === 'assessed' ? <Badge variant="success">{tr('ops.ret.assessed')}</Badge> : <Badge variant="warning">{tr('ops.ret.awaiting')}</Badge>
}
