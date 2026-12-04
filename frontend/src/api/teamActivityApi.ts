import { at } from '@/i18n/admin'
import { formatDate } from '@/lib/format'
import api from './client'
import type { ApiResponse } from '@/types'

/** One staff member's figures for the chosen period (Admin → Roles). */
export interface TeamMemberActivity {
  _id: string
  name: string
  email: string
  role: string
  isActive: boolean
  lastActive: string | null
  signIns: number
  /** Changes outside orders: products, stock, coupons, settings… */
  changes: number
  orderSteps: number
  confirmed: number
  shipped: number
  delivered: number
  cancelled: number
  calls: number
  ordersAdded: number
}

export interface StaffActivityDetail {
  days: number
  member: { _id: string; name: string; email: string; role: string; isActive: boolean; since: string }
  summary: TeamMemberActivity & { activeDays: number }
  /** Orders they confirmed or added in the period, by where they are now */
  handled: { total: number; done: number; open: number; returned: number; cancelled: number; finishedRate: number | null }
  unfinished: { _id: string; orderNumber: string; status: string; statusLabel: string; customer: string; total: number; since: string; stuck: boolean }[]
  /** reason: why it was deleted (typed by the staff member) */
  feed: { at: string; action: string; kind: string; link?: string; detail?: string; reason?: string; snapshot?: Record<string, unknown> }[]
}

export const ACTIVITY_PERIODS = [7, 30, 90, 365] as const

/** One line of Admin → Team history */
export interface TeamHistoryItem {
  at: string
  action: string
  kind: string
  link?: string
  detail?: string
  /** Deletes: why (typed by the staff member) */
  reason?: string
  /** Deletes: a copy of what was deleted (order, customer, product) */
  snapshot?: Record<string, unknown>
  by: string
  byName: string
  role: string
  orderNumber?: string
  status?: string
  channel?: string
  outcome?: string
}

/** An order a staff member worked on (added, moved or called about) */
export interface TeamHistoryOrder {
  _id: string
  orderNumber: string
  status: string
  outcome: 'done' | 'open' | 'returned' | 'cancelled'
  customer: string
  total: number
  createdAt: string
  updatedAt: string
  addedBy: { _id: string; name: string } | null
  staff: { _id: string; name: string; steps: number }[]
  last: { by: string; byName: string; status: string; at: string } | null
}

export interface TeamHistory {
  days: number
  staff: { _id: string; name: string; role: string; isActive: boolean }[]
  feed: TeamHistoryItem[]
  orders: TeamHistoryOrder[]
}

export const teamActivityApi = {
  team: (days: number) => api.get<ApiResponse<{ days: number; staff: TeamMemberActivity[] }>>('/admin/team-activity', { params: { days } }),
  member: (id: string, days: number) => api.get<ApiResponse<StaffActivityDetail>>(`/admin/team-activity/${id}`, { params: { days } }),
  /** Admin → Team history: everything the staff did and their orders (one person with `staff`) */
  history: (days: number, staff?: string) => api.get<ApiResponse<TeamHistory>>('/admin/team-history', { params: { days, ...(staff ? { staff } : {}) } }),
}

/** "5 min ago", "3 h ago", "2 days ago", or the date. */
export function timeAgo(value: string | null | undefined) {
  if (!value) return at('common.ago.never')
  const ms = Date.now() - new Date(value).getTime()
  const min = Math.round(ms / 60_000)
  if (min < 1) return at('common.ago.now')
  if (min < 60) return at('common.ago.min', { n: min })
  const h = Math.round(min / 60)
  if (h < 24) return at('common.ago.hours', { n: h })
  const d = Math.round(h / 24)
  if (d < 30) return at(d === 1 ? 'common.ago.day' : 'common.ago.days', { n: d })
  return formatDate(value)
}
