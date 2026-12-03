import api from './client'
import type { SocialOverview } from '@/types/social'
import type { AdCampaign, AdCampaignDetail, AdCampaignPayload, AdRange, AdsOverview } from '@/types/ads'
import type {
  AnalyticsReport,
  ExpenseCategory,
  ProfitReport,
  ProductCostSheet,
  ProfitSummary,
  ProductVariant,
  SalesAnalytics,
  SalesRange,
  ApiResponse,
  Brand,
  Category,
  ContactInboxMessage,
  Coupon,
  DashboardStats,
  NewsletterSub,
  NewsletterOverview,
  NewsletterDraft,
  NewsletterSendResult,
  Order,
  OrderStatus,
  OrderContactAttempt,
  Product,
  ProductFilters,
  PushCampaign,
  PushOverview,
  PushSendPayload,
  StoreSettings,
  EmailMessageEvent,
  CustomerListParams,
  CustomerProfile,
  CustomerRow,
  CustomerSummary,
  CustomerUpdatePayload,
  WholesaleReviewPayload,
  SentEmail,
  User,
  SetupDetail,
  SetupListRow,
  DepositMethod,
} from '@/types'

/** Drops empty filter values so they are not sent as "?type=". */
function cleanParams<T extends object>(params?: T) {
  if (!params) return undefined
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

/** Admin → Settings → Storage: database size against the plan, and Cloudinary's usage when connected */
export type StorageReport = {
  usedBytes: number
  limitBytes: number
  limitMb: number
  /** set = chosen in the Storage box; server = STORAGE_LIMIT_MB; default = free plan (512 MB) */
  limitSource: 'set' | 'server' | 'default'
  percent: number
  level: 'ok' | 'watch' | 'high'
  photos: { count: number; bytes: number; share: number }
  counts: { products: number; orders: number; customers: number }
  cloudinary: boolean
  suggestCloudinary: boolean
  cloudinaryUsage: {
    plan: string | null
    storageBytes: number | null
    bandwidthBytes: number | null
    creditsUsed: number | null
    creditsLimit: number | null
    creditsPercent: number | null
    level: 'ok' | 'watch' | 'high'
  } | null
  checkedAt: string
}

/** Your payment details, with who changed them last */
type PaymentDetails ={ depositMethods: DepositMethod[]; depositInstructions: string; changedAt?: string | null; changedBy?: string | null }

export const adminApi = {
  dashboard: () => api.get<ApiResponse<DashboardStats>>('/admin/dashboard'),
  /** Admin → Analytics report for the last `days` days. */
  analytics: (days: SalesRange) => api.get<ApiResponse<AnalyticsReport>>('/admin/analytics', { params: { days } }),
  /** Admin → Profit: costs and what the shop really earned */
  profit: {
    report: (days: SalesRange) => api.get<ApiResponse<ProfitReport>>('/admin/profit', { params: { days } }),
    summary: (days: SalesRange) => api.get<ApiResponse<ProfitSummary>>('/admin/profit/summary', { params: { days } }),
    setOrderCosts: (id: string, body: { delivery?: number | null; other?: number | null; note?: string }) =>
      api.patch<ApiResponse<unknown>>(`/admin/profit/orders/${id}`, body),
    setCourier: (body: { delivered: number; returned: number }) => api.put<ApiResponse<unknown>>('/admin/profit/courier', body),
    costSheet: (params: { q?: string; category?: string; missing?: boolean; page?: number }) =>
      api.get<ApiResponse<ProductCostSheet>>('/admin/profit/products', { params: { ...params, missing: params.missing ? 1 : undefined } }),
    setProductCost: (
      id: string,
      body: { costPrice?: number | null; delivery?: number | null; other?: number | null },
      applyToPastOrders = true
    ) =>
      api.patch<ApiResponse<{ ordersUpdated: number }>>(`/admin/profit/products/${id}`, { ...body, applyToPastOrders }),
    addExpense: (body: { label: string; category: ExpenseCategory; amount: number; day: string; note?: string }) =>
      api.post<ApiResponse<unknown>>('/admin/profit/expenses', body),
    deleteExpense: (id: string) => api.delete<ApiResponse<unknown>>(`/admin/profit/expenses/${id}`),
  },
  /** Revenue / orders per day, totals vs the previous period, best sellers (owner view). */
  dashboardSales: (days: SalesRange) =>
    api.get<ApiResponse<SalesAnalytics>>('/admin/dashboard/sales', { params: { days } }),

  /** Admin → Orders → Deposits & payments: your payment details (RIB, Cash Plus…) */
  depositMethods: {
    get: () => api.get<ApiResponse<PaymentDetails>>('/admin/deposit-methods'),
    /** Owner only (settings permission) */
    save: (payload: { depositMethods: DepositMethod[]; depositInstructions: string }) =>
      api.put<ApiResponse<PaymentDetails>>('/admin/deposit-methods', payload),
  },

  /** Admin → Complete your setup: hand-picked recommendations per main product */
  setup: {
    list: () => api.get<ApiResponse<SetupListRow[]>>('/admin/setup'),
    get: (productId: string) => api.get<ApiResponse<SetupDetail>>(`/admin/setup/${productId}`),
    save: (
      productId: string,
      payload: { items: { productId: string; enabled: boolean }[]; fillWithAutomatic: boolean; hidden?: string[]; off?: boolean }
    ) =>
      api.put<ApiResponse<SetupDetail>>(`/admin/setup/${productId}`, payload),
  },

  products: {
    /** Move photos stored in the database to Cloudinary (dryRun: just count; cloudinary: keys set) */
    movePhotos: (payload: { dryRun?: boolean; skip?: string[] }) =>
      api.post<
        ApiResponse<{ cloudinary: boolean; remaining: number; photos?: number; processed: { key: string; name: string; moved: number; failed: number }[] }>
      >('/admin/products/move-photos', payload),
    /** Copy photos linked from other websites into our storage (dryRun: just count) */
    importPhotos: (payload: { dryRun?: boolean; skip?: string[] }) =>
      api.post<
        ApiResponse<{ remaining: number; photos?: number; processed: { productId: string; name: string; copied: number; failed: number }[] }>
      >('/admin/products/import-photos', payload),
    /** "Complete your setup" preview for the product form (unsaved values) */
    setupPreview: (payload: {
      productId?: string
      name: string
      category: string
      specTemplate?: string
      tags: string[]
      specs: Record<string, string>
      picks: string[]
      hidden: string[]
    }) =>
      api.post<ApiResponse<{ kind: string; wanted: { kind: string; available: number }[]; items: Product[] }>>(
        '/admin/setup-preview',
        payload
      ),
    get: (id: string) => api.get<ApiResponse<Product>>(`/admin/products/${id}`),
    create: (payload: Partial<Product>) =>
      api.post<ApiResponse<Product>>('/admin/products', payload),
    update: (id: string, payload: Partial<Product>) =>
      api.patch<ApiResponse<Product>>(`/admin/products/${id}`, payload),
    /** Delete with a reason (kept in Team history) */
    remove: (id: string, payload: { reason: string }) => api.delete<ApiResponse<null>>(`/admin/products/${id}`, { data: payload }),
    /** Low-stock threshold, and/or a new sellable count (logged adjustment: reason + approval rights). */
    inventory: (id: string, payload: { stock?: number; lowStockThreshold?: number; reason?: string }) =>
      api.patch<ApiResponse<Product>>(`/admin/products/${id}/inventory`, payload),
    /** Variants: copy this product as a new option, or link an existing product (productId). */
    addVariant: (
      id: string,
      payload: {
        attributes?: string[]
        productId?: string
        specs?: Record<string, string>
        price?: number
        stock?: number
        sku?: string
        isActive?: boolean
      }
    ) =>
      api.post<ApiResponse<Product>>(`/admin/products/${id}/variants`, payload),
    updateVariants: (id: string, payload: { attributes?: string[]; labels?: Record<string, string> }) =>
      api.patch<ApiResponse<ProductVariant[]>>(`/admin/products/${id}/variants`, payload),
    leaveVariants: (id: string) => api.delete<ApiResponse<null>>(`/admin/products/${id}/variants`),
    list: (filters?: ProductFilters) =>
      api.get<ApiResponse<Product[]>>('/products', {
        params: { admin: true, ...filters, limit: filters?.limit ?? 20 },
      }),
  },

  categories: {
    create: (payload: Partial<Category>) =>
      api.post<ApiResponse<Category>>('/admin/categories', payload),
    update: (id: string, payload: Partial<Category>) =>
      api.patch<ApiResponse<Category>>(`/admin/categories/${id}`, payload),
    /** Deletes the category and its products. */
    remove: (id: string) => api.delete<ApiResponse<null>>(`/admin/categories/${id}`),
    /** Adds the suggested sub-categories (Components › RAM, Storage…) missing under the main ones */
    addSuggested: () => api.post<ApiResponse<{ created: number; moved?: number; mains: string[] }>>('/admin/categories/suggested'),
  },

  brands: {
    create: (payload: Partial<Brand>) =>
      api.post<ApiResponse<Brand>>('/admin/brands', payload),
    update: (id: string, payload: Partial<Pick<Brand, 'name' | 'logo' | 'isActive'>>) =>
      api.patch<ApiResponse<Brand>>(`/admin/brands/${id}`, payload),
    remove: (id: string) => api.delete<ApiResponse<null>>(`/admin/brands/${id}`),
  },

  orders: {
    list: (params?: {
      page?: number
      limit?: number
      status?: string
      q?: string
      from?: string
      to?: string
      sort?: string
      /** Orders with a deposit: due, reported (sent, to check), paid or any */
      deposit?: 'due' | 'reported' | 'paid' | 'any'
      /** A source (lib/orderOrigin.ts) or "other_channels" = all except the website */
      origin?: string
    }) =>
      api.get<ApiResponse<Order[]>>('/admin/orders', { params }),
    /** An order from social media, the phone or the shop (Admin → Orders → New order) */
    create: (payload: {
      origin: string
      status: 'pending' | 'confirmed' | 'delivered'
      items: { productId: string; qty: number; price?: number }[]
      customer: { fullName?: string; phone: string; email?: string; city: string; line1?: string }
      shipping?: number
      discount?: number
      deliveryCost?: number
      adminNote?: string
    }) => api.post<ApiResponse<Order>>('/admin/orders', payload),
    get: (id: string) => api.get<ApiResponse<Order>>(`/admin/orders/${id}`),
    updateStatus: (
      id: string,
      payload: {
        orderStatus: OrderStatus
        adminNote?: string
        /** Shown to the customer */
        note?: string
        /** Staff only */
        staffNote?: string
        reason?: string
        rescheduledFor?: string
        /** Confirm although the deposit is not received yet */
        depositOverride?: boolean
      }
    ) => api.patch<ApiResponse<Order>>(`/admin/orders/${id}/status`, payload),
    logContact: (id: string, payload: Pick<OrderContactAttempt, 'channel' | 'outcome' | 'note'>) =>
      api.post<ApiResponse<Order>>(`/admin/orders/${id}/contacts`, payload),
    addDepositProof: (id: string, image: string) =>
      api.post<ApiResponse<Order>>(`/admin/orders/${id}/deposit-proofs`, { image }),
    removeDepositProof: (id: string, proofId: string) =>
      api.delete<ApiResponse<Order>>(`/admin/orders/${id}/deposit-proofs/${proofId}`),
    depositProofImage: (id: string, proofId: string) =>
      api.get<Blob>(`/admin/orders/${id}/deposit-proofs/${proofId}`, { responseType: 'blob' }),
    depositReceipt: (id: string) =>
      api.get<Blob>(`/admin/orders/${id}/deposit-receipt`, { responseType: 'blob' }),
    setDeposit: (
      id: string,
      payload: {
        amount?: number
        received?: boolean
        payment?: { methodId: string; payerName?: string; reference?: string; note?: string }
        methodIds?: string[]
        feeCredit?: number
      }
    ) =>
      api.patch<ApiResponse<Order>>(`/admin/orders/${id}/deposit`, payload),
    /** A delivered sale undone in one step: products back, money back, where the product goes */
    returnRefund: (id: string, payload: ReturnRefundPayload) =>
      api.post<ApiResponse<Order>>(`/admin/orders/${id}/return-refund`, payload),
    recordRefund: (id: string, payload: { amount: number; reason: string; itemsReturned?: boolean }) =>
      api.post<ApiResponse<Order>>(`/admin/orders/${id}/refunds`, payload),
    /** Delete with a reason; stock: per product, fine (back in stock) / issue (defective) / lost */
    remove: (id: string, payload: { reason: string; stock?: Record<string, 'fine' | 'issue' | 'lost'> }) =>
      api.delete<ApiResponse<null>>(`/admin/orders/${id}`, { data: payload }),
  },

  customers: {
    list: (params?: CustomerListParams) =>
      api.get<ApiResponse<CustomerRow[]>>('/admin/customers', { params: cleanParams(params) }),
    summary: (params?: { from?: string; to?: string }) =>
      api.get<ApiResponse<CustomerSummary>>('/admin/customers/summary', { params: cleanParams(params) }),
    /** The filtered list as a table, for the printable page (Customers → Export PDF). */
    exportTable: (params?: CustomerListParams) =>
      api.get<ApiResponse<CustomerExportTable>>('/admin/customers/export', { params: { ...cleanParams(params), format: 'json' } }),
    profile: (id: string, params?: { from?: string; to?: string }) =>
      api.get<ApiResponse<CustomerProfile>>(`/admin/customers/${id}`, { params: cleanParams(params) }),
    update: (id: string, payload: CustomerUpdatePayload) =>
      api.patch<ApiResponse<CustomerProfile>>(`/admin/customers/${id}`, payload),
    setActive: (id: string, isActive: boolean) =>
      api.patch<ApiResponse<CustomerProfile>>(`/admin/customers/${id}`, { isActive }),
    reviewWholesale: (id: string, payload: WholesaleReviewPayload) =>
      api.post<ApiResponse<CustomerProfile>>(`/admin/customers/${id}/wholesale`, payload),
    /** Delete with a reason (kept in Team history) */
    remove: (id: string, payload: { reason: string }) => api.delete<ApiResponse<null>>(`/admin/customers/${id}`, { data: payload }),
    /** One-time link (24 h) to choose a new password, for the owner to send on WhatsApp */
    passwordLink: (id: string) =>
      api.post<ApiResponse<{ link: string; expiresAt: string; name: string; phone?: string }>>(`/admin/customers/${id}/password-link`),
  },

  users: {
    list: (params?: {
      page?: number
      limit?: number
      q?: string
      role?: 'all' | 'staff' | User['role']
    }) => api.get<ApiResponse<User[]>>('/admin/users', { params }),
    create: (payload: {
      name?: string
      email: string
      password: string
      role: Exclude<User['role'], 'customer' | 'admin'>
    }) => api.post<ApiResponse<User>>('/admin/users', payload),
    /** A staff member who did not get the verification email: send it again, or mark verified */
    /** Owner sets a staff member's password (staff cannot change their own) */
    setPassword: (id: string, password: string) =>
      api.post<ApiResponse<User>>(`/admin/users/${id}/password`, { password }),
    verifyEmail: (id: string, action: 'resend' | 'mark') =>
      api.post<ApiResponse<User>>(`/admin/users/${id}/verify-email`, { action }),
    setRole: (id: string, role: Exclude<User['role'], 'admin'>) =>
      api.patch<ApiResponse<User>>(`/admin/users/${id}/role`, { role }),
  },

  /** Fake-order protection: a number's order history, blocked numbers */
  phoneGuard: {
    history: (phone: string, exclude?: string) =>
      api.get<ApiResponse<PhoneHistory>>('/admin/phone-history', { params: { phone, exclude } }),
    list: () => api.get<ApiResponse<BlockedPhoneRow[]>>('/admin/blocked-phones'),
    block: (phone: string, reason?: string) =>
      api.post<ApiResponse<{ _id: string; already: boolean }>>('/admin/blocked-phones', { phone, reason }),
    /** By the row id or by the phone number itself */
    unblock: (idOrPhone: string) => api.delete<ApiResponse<null>>(`/admin/blocked-phones/${encodeURIComponent(idOrPhone)}`),
  },

  /** Admin → Social media (Facebook, Instagram, TikTok) */
  social: {
    overview: () => api.get<ApiResponse<SocialOverview>>('/admin/social'),
    /** Update my numbers: followers (and posts) typed for a day */
    saveNumbers: (day: string, entries: { platform: 'facebook' | 'instagram' | 'tiktok'; followers: number; posts?: number }[]) =>
      api.post<ApiResponse<{ saved: number }>>('/admin/social/numbers', { day, entries }),
    deleteNumbers: (platform: string, day: string) => api.delete<ApiResponse<null>>(`/admin/social/numbers/${platform}/${day}`),
  },

  ads: {
    overview: (days: AdRange) => api.get<ApiResponse<AdsOverview>>('/admin/ads', { params: { days } }),
    get: (id: string) => api.get<ApiResponse<AdCampaignDetail>>(`/admin/ads/${id}`),
    create: (payload: AdCampaignPayload) => api.post<ApiResponse<AdCampaign>>('/admin/ads', payload),
    update: (id: string, payload: Partial<AdCampaignPayload>) => api.patch<ApiResponse<AdCampaign>>(`/admin/ads/${id}`, payload),
    remove: (id: string) => api.delete<ApiResponse<null>>(`/admin/ads/${id}`),
    addSpend: (id: string, payload: { amount: number; day: string; note?: string }) =>
      api.post<ApiResponse<{ id: string }>>(`/admin/ads/${id}/spend`, payload),
    removeSpend: (id: string, spendId: string) => api.delete<ApiResponse<null>>(`/admin/ads/${id}/spend/${spendId}`),
  },

  coupons: {
    list: () => api.get<ApiResponse<Coupon[]>>('/admin/coupons'),
    create: (payload: Partial<Coupon>) =>
      api.post<ApiResponse<Coupon>>('/admin/coupons', payload),
    update: (id: string, payload: Partial<Coupon>) =>
      api.patch<ApiResponse<Coupon>>(`/admin/coupons/${id}`, payload),
    remove: (id: string) => api.delete<ApiResponse<null>>(`/admin/coupons/${id}`),
  },

  emails: {
    list: (params?: { page?: number; limit?: number; to?: string }) =>
      api.get<ApiResponse<SentEmail[]>>('/admin/emails', { params }),
    send: (payload: { to: string; subject: string; message: string; orderId?: string }) =>
      api.post<ApiResponse<{ sentTo: string }>>('/admin/emails', payload),
  },

  messages: {
    list: (params?: { page?: number; limit?: number; status?: string }) =>
      api.get<ApiResponse<ContactInboxMessage[]>>('/admin/messages', { params }),
    update: (id: string, status: ContactInboxMessage['status']) =>
      api.patch<ApiResponse<ContactInboxMessage>>(`/admin/messages/${id}`, { status }),
  },

  subscribers: {
    list: () => api.get<ApiResponse<NewsletterSub[]>>('/admin/subscribers'),
  },

  newsletter: {
    overview: () => api.get<ApiResponse<NewsletterOverview>>('/admin/newsletter'),
    preview: (draft: NewsletterDraft) => api.post<ApiResponse<{ html: string }>>('/admin/newsletter/preview', draft),
    test: (draft: NewsletterDraft) => api.post<ApiResponse<{ sentTo: string }>>('/admin/newsletter/test', draft),
    send: (draft: NewsletterDraft) => api.post<ApiResponse<NewsletterSendResult>>('/admin/newsletter/send', draft),
    continue: (id: string) => api.post<ApiResponse<NewsletterSendResult>>(`/admin/newsletter/${id}/continue`),
  },

  push: {
    overview: () => api.get<ApiResponse<PushOverview>>('/admin/push'),
    send: (payload: PushSendPayload) =>
      api.post<ApiResponse<PushCampaign>>('/admin/push/send', payload),
    test: (payload: PushSendPayload) =>
      api.post<ApiResponse<{ targeted: number; delivered: number; failed: number }>>(
        '/admin/push/test',
        payload
      ),
  },

  settings: {
    /** Full settings incl. private fields (tiers, segments, email config). */
    get: () => api.get<ApiResponse<StoreSettings>>('/admin/settings'),
    /** Database size against the plan's limit, and how much of it is photos (Settings → General). */
    storage: () => api.get<ApiResponse<StorageReport>>('/admin/storage'),
    /** The MongoDB plan size in MB (0 = back to the default 512 MB) */
    setStorageLimit: (limitMb: number) => api.patch<ApiResponse<StorageReport>>('/admin/storage', { limitMb }),
    update: (payload: Partial<StoreSettings>) =>
      api.patch<ApiResponse<StoreSettings>>('/settings', payload),
  },
  emailTest: (type: EmailMessageEvent) =>
    api.post<ApiResponse<{ sentTo: string }>>('/admin/email-test', { type }),
}

export type PhoneHistory = {
  blocked: { _id: string; reason: string; createdAt: string } | null
  orders: number
  delivered: number
  refused: number
  cancelled: number
  failedAttempts: number
  risk: 'blocked' | 'high' | 'watch' | 'good' | 'new'
  recent: { _id: string; orderNumber: string; status: string; total: number; createdAt: string }[]
}

export type BlockedPhoneRow = { _id: string; phone: string; reason: string; by: string; createdAt: string }

export type ReturnRefundPayload = {
  lines: { productId: string; qty: number; serials?: string[] }[]
  reason: 'defective' | 'wrong-item' | 'changed-mind'
  note?: string
  amount: number
  method: 'cash' | 'transfer' | 'other'
  outcome: 'inspect' | 'restock' | 'write-off'
}

/** Customers → Export: the columns (with their kind) and one row per customer. */
export type CustomerExportTable = {
  columns: { header: string; type?: 'text' | 'number' | 'money' | 'percent' | 'date'; width?: number }[]
  rows: (string | number | null)[][]
}
