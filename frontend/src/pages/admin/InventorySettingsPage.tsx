import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { Spinner } from '@/components/ui/Spinner'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { InventoryNav } from '@/components/admin/inventory/InventoryNav'
import { InventorySettings } from '@/components/admin/InventorySettings'
import { useAdminT } from '@/store/adminLangStore'

/** Inventory → Settings: inspection of new deliveries, storage places and stock statuses
 * (moved here from Admin → Settings, next to the stock they are about). */
export function InventorySettingsPage() {
  const tr = useAdminT()
  const settings = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await adminApi.settings.get()).data.data,
  })
  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <InventoryNav />
      <AdminHeader title={tr('inv.settingsTitle')} description={tr('inv.settingsDesc')} />
      {settings.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : settings.isError ? (
        <QueryErrorState onRetry={() => settings.refetch()} />
      ) : (
        <InventorySettings settings={settings.data} />
      )}
    </div>
  )
}
