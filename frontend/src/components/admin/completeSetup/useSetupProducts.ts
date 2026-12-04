/** Data hooks of the "Complete your setup" editor (pages/admin/CompleteSetupAdmin.tsx): product search and removing a product's setup. */
import { useDeferredValue } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { getErrorMessage } from '@/api/client'
import { toast } from '@/store/toastStore'
import { useAdminT } from '@/store/adminLangStore'

const OBJECT_ID = /^[a-f0-9]{24}$/i

/** Search the catalog by name, SKU or product ID, and/or list a whole category. */
export function useProductSearch(query: string, category: string) {
  const q = useDeferredValue(query.trim())
  return useQuery({
    queryKey: ['admin-setup-search', q, category],
    queryFn: async () => {
      if (OBJECT_ID.test(q)) {
        try {
          return [(await adminApi.products.get(q)).data.data]
        } catch {
          return []
        }
      }
      return (
        await adminApi.products.list({
          q: q.length >= 2 ? q : undefined,
          category: category || undefined,
          limit: category ? 60 : 12,
          sort: 'name',
        })
      ).data.data
    },
    enabled: q.length >= 2 || Boolean(category),
  })
}

/** Remove a product from Complete your setup: its list is cleared and it goes back to automatic suggestions. */
export function useRemoveSetup(onDone?: (id: string) => void) {
  const qc = useQueryClient()
  const tr = useAdminT()
  return useMutation({
    mutationFn: (id: string) => adminApi.setup.save(id, { items: [], fillWithAutomatic: true, hidden: [], off: false }),
    onSuccess: (res, id) => {
      qc.setQueryData(['admin-setup', id], res.data.data)
      void qc.invalidateQueries({ queryKey: ['admin-setup-list'] })
      void qc.invalidateQueries({ queryKey: ['products', 'recommendations', id] })
      toast.success(tr('pe.cs.removedToast'))
      onDone?.(id)
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  })
}
