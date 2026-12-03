import api from './client'
import type { ApiResponse } from '@/types'

/** Admin → Business → Business customers: a company that buys from the shop */
export interface BusinessCustomer {
  _id: string
  company: string
  name: string
  email: string
  phone: string
  taxId: string
  type: 'retail' | 'wholesale' | 'business'
  status: 'none' | 'pending' | 'approved' | 'rejected'
  tier: { name: string; discountPercent: number } | null
  paymentTerms: string
  address: string
  contactName: string
  /** The application, while it waits for the owner */
  requestedType: 'business' | 'wholesale' | null
  applicationMessage: string
  requestedAt: string | null
  orders: number
  open: number
  wholesaleOrders: number
  /** Delivered orders, in DH */
  bought: number
  lastOrderAt: string | null
  since: string
}

export interface PriceTier {
  id: string
  name: string
  discountPercent: number
}

export interface BusinessCustomers {
  tiers: PriceTier[]
  summary: { accounts: number; approved: number; pending: number; bought: number; openOrders: number }
  items: BusinessCustomer[]
}

/** The editable part of a supplier card */
export interface SupplierCard {
  name: string
  contactName?: string
  phone?: string
  email?: string
  ice?: string
  city?: string
  address?: string
  sells?: string
  paymentTerms?: string
  notes?: string
  isActive?: boolean
}

/** Admin → Business → Suppliers: a saved card, or a name found only on stock receipts (saved: false) */
export interface SupplierRow extends SupplierCard {
  _id: string
  nameKey: string
  saved: boolean
  receipts: number
  units: number
  /** What was paid (receipts with a unit cost); absent for staff who may not see costs */
  spent?: number | null
  firstAt: string | null
  lastAt: string | null
}

export interface SupplierList {
  summary: { suppliers: number; unsaved: number; receipts: number; spent?: number }
  items: SupplierRow[]
}

export interface SupplierDetail {
  card: (SupplierCard & { _id: string }) | null
  name: string
  nameKey: string
  totals: { receipts: number; units: number; spent?: number | null; firstAt: string | null; lastAt: string | null }
  receipts: { _id: string; reference: string; receivedAt: string; lines: number; units: number; cost?: number | null }[]
  products: { product: string; name: string; sku: string; qty: number; lastCost?: number; lastAt: string }[]
}

/** "Make a business customer": company details and the price tier they get */
export interface PromotePayload {
  customerType: 'business' | 'wholesale'
  companyName: string
  contactName?: string
  taxId?: string
  phone?: string
  address?: string
  tierId: string
  paymentTerms?: string
}

export const businessApi = {
  customers: () => api.get<ApiResponse<BusinessCustomers>>('/admin/business/customers'),
  promote: (id: string, payload: PromotePayload) => api.post<ApiResponse<{ promoted: boolean }>>(`/admin/business/customers/${id}/promote`, payload),
  suppliers: () => api.get<ApiResponse<SupplierList>>('/admin/business/suppliers'),
  supplier: (name: string) => api.get<ApiResponse<SupplierDetail>>('/admin/business/supplier', { params: { name } }),
  createSupplier: (card: SupplierCard) => api.post<ApiResponse<SupplierCard & { _id: string }>>('/admin/business/suppliers', card),
  updateSupplier: (id: string, card: Partial<SupplierCard>) => api.patch<ApiResponse<SupplierCard & { _id: string }>>(`/admin/business/suppliers/${id}`, card),
  deleteSupplier: (id: string) => api.delete<ApiResponse<{ deleted: boolean }>>(`/admin/business/suppliers/${id}`),
}
