/** Shared helpers of Admin → Ads & campaigns (pages/admin/Ads.tsx and its parts): today, tracking link, copy, return colour */
import { toast } from '@/store/toastStore'
import { absolute } from '@/lib/structuredData'
import { trackingLink } from '@/lib/adTracking'
import type { AdCampaign, AdResults } from '@/types/ads'
import { moroccoDay } from '@/lib/moroccoDay'
import { at } from '@/i18n/admin'

// Today in Morocco time (not UTC: just after midnight it would still be yesterday)
export const today = () => moroccoDay()
const shopOrigin = () => absolute('/').replace(/\/$/, '')
export const linkOf = (c: AdCampaign) => trackingLink(shopOrigin(), c.landingPath, c.trackingQuery)

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(at('money.ads.copied'))
  } catch {
    toast.error(at('money.ads.copyFail'))
  }
}

/** Return for 1 DH spent: green when the ad brings more than it costs, red when less */
export const roasTone = (r: AdResults) => (r.roas === null ? undefined : r.roas >= 1 ? 'good' : 'bad')
