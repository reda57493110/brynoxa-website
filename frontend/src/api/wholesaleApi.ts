import api from './client'
import type { ApiResponse, MyWholesale, WholesaleTerms } from '@/types'

/** A customer asking for a business account (account page, or at sign-up) */
export interface BusinessApplication {
  customerType?: 'business' | 'wholesale'
  companyName: string
  taxId?: string
  phone?: string
  address?: string
  message?: string
}

/** Signed-in customer: business account status, request, and checkout pricing. */
export const wholesaleApi = {
  me: () => api.get<ApiResponse<MyWholesale>>('/wholesale/me'),
  pricing: () => api.get<ApiResponse<{ terms: WholesaleTerms | null }>>('/wholesale/pricing'),
  apply: (payload: BusinessApplication) => api.post<ApiResponse<MyWholesale>>('/wholesale/apply', payload),
}
