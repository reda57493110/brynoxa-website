import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/adminApi'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { WholesaleTiersSettings } from '@/components/admin/WholesaleTiersSettings'
import { CustomerSegmentSettings } from '@/components/admin/CustomerSegmentSettings'
import { BlockedPhonesSettings } from '@/components/admin/settings/BlockedPhonesSettings'
import { QueryErrorState } from '@/components/ui/QueryErrorState'
import { Spinner } from '@/components/ui/Spinner'
import { useAdminT } from '@/store/adminLangStore'

/**
 * Admin → Customers & pricing (its own page, next to Coupons; it used to be a Settings tab):
 * price tiers for business / wholesale customers, customer groups (new, inactive, big spenders)
 * and blocked phone numbers (fake orders). Saved in the store settings.
 */
export function Pricing() {
  const tr = useAdminT()
  const settings = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await adminApi.settings.get()).data.data,
  })
  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <AdminHeader title={tr('nav.pricing')} description={tr('pricing.desc')} />
      {settings.isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : settings.isError ? (
        <QueryErrorState onRetry={() => settings.refetch()} />
      ) : (
        <div className="space-y-4 sm:space-y-6">
          <WholesaleTiersSettings settings={settings.data} />
          <CustomerSegmentSettings settings={settings.data} />
          <BlockedPhonesSettings />
        </div>
      )}
    </div>
  )
}
