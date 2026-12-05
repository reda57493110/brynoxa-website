import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ordersApi } from '@/api/ordersApi'
import { forgetGuestReceipts, guestReceiptsToClaim } from '@/lib/guestReceipt'
import { useAuthStore } from '@/store/authStore'
import { toast } from '@/store/toastStore'
import { useT } from '@/hooks/useT'

/**
 * Shop layout: a customer who ordered as a guest in this tab, then created an account / signed in /
 * used Google, finds those orders in My orders. Runs once per sign-in; staff accounts are skipped.
 */
export function useClaimGuestOrders() {
  const t = useT()
  const qc = useQueryClient()
  const user = useAuthStore((s) => (s.accessToken ? s.user : null))
  const done = useRef<string | null>(null)
  useEffect(() => {
    if (!user || user.role !== 'customer' || done.current === user._id) return
    done.current = user._id
    const receipts = guestReceiptsToClaim()
    if (!receipts.length) return
    ordersApi
      .claimGuestOrders(receipts)
      .then((res) => {
        const claimed = res.data.data.claimed
        // Orders that cannot move (another account's, deleted) are not asked again
        forgetGuestReceipts(receipts.map((r) => r.orderNumber))
        if (!claimed.length) return
        void qc.invalidateQueries({ queryKey: ['orders'] })
        void qc.invalidateQueries({ queryKey: ['order'] })
        toast.success(t('orders.addedToAccount'))
      })
      .catch(() => {
        // Network trouble: tried again at the next sign-in
        done.current = null
      })
  }, [user, qc, t])
}
