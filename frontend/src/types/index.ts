export interface ApiMeta {
  page: number
  limit: number
  total: number
  pages: number
  /** Search with no exact match: related products for these words (the others matched nothing) */
  related?: { words: string[]; dropped: string[] }
}

export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
  meta?: ApiMeta
}

export interface Address {
  _id?: string
  label: string
  fullName: string
  line1: string
  line2?: string
  city: string
  state?: string
  postalCode?: string
  country?: string
  phone: string
  isDefault?: boolean
}

export interface User {
  _id: string
  name: string
  email: string
  role: 'customer' | 'admin' | 'orders' | 'catalog' | 'support' | 'marketing'
  phone?: string
  addresses: Address[]
  avatar?: string
  isActive: boolean
  isGuest?: boolean
  mfaEnabled?: boolean
  /** false = has not confirmed their email yet (staff cannot sign in until then) */
  emailVerified?: boolean
  /** Staff creation: whether the verification email went out */
  verificationSent?: boolean
  /** Staff without 2-step: last day to turn it on (then staff pages ask for it). */
  mfaSetupDeadline?: string | null
  customerType?: CustomerType
  wholesaleStatus?: WholesaleStatus
  createdAt?: string
  updatedAt?: string
}

export type CustomerType = 'retail' | 'wholesale' | 'business'
export type WholesaleStatus = 'none' | 'pending' | 'approved' | 'rejected'

export interface AuthPayload {
  user?: User
  accessToken?: string
  mfaRequired?: boolean
  mfaToken?: string
  verificationRequired?: boolean
}

export interface SessionPayload {
  user: User | null
  accessToken: string | null
}

/** One option of a product sold in several versions (own SKU, price and stock). */
export interface ProductVariant {
  _id: string
  name: string
  slug: string
  sku: string
  price: number
  compareAtPrice?: number
  stock: number
  specs: Record<string, string>
  specTemplate?: string
  variantLabel?: string
  isActive: boolean
  image?: string
}

export interface Category {
  _id: string
  name: string
  slug: string
  description?: string
  image?: string
  parent?: string | Category | null
  isActive: boolean
  sortOrder: number
  /** Spec form for products in this category (lib/specs.ts template id). */
  specTemplate?: string
  /** Staff list only: products in this category. */
  productCount?: number
  /** Shop list with ?emptySubs: a sub-category with nothing to buy yet ("Coming soon") */
  empty?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface Brand {
  _id: string
  name: string
  slug: string
  logo?: string
  isActive: boolean
  /** Staff list only: products using this brand */
  productCount?: number
  createdAt?: string
  updatedAt?: string
}

export interface ProductImage {
  url: string
  publicId?: string
  alt?: string
  isPrimary?: boolean
}

/** Optional upfront deposit for COD: fixed DH per unit, or % of the line price. */
export interface ProductDeposit {
  type: 'fixed' | 'percent'
  value: number
}

export interface ProductText {
  description?: string
  shortDescription?: string
}

export interface Product {
  _id: string
  name: string
  slug: string
  sku: string
  description: string
  shortDescription?: string
  /** French / Arabic texts; empty = the main text */
  translations?: { fr?: ProductText; ar?: ProductText }
  category: Category | string
  brand: Brand | string
  images: ProductImage[]
  price: number
  compareAtPrice?: number
  /** Staff-only; only present in admin product responses */
  costPrice?: number | null
  /** Condition of the units this listing sells */
  condition?: ProductCondition
  /** Disclosure shown on refurbished / used listings */
  conditionNote?: string
  serialTracking?: boolean
  baseProduct?: string
  inventoryLocation?: string
  deposit?: ProductDeposit | null
  /** Hand-picked recommendations (ids; populated objects in the admin product view) */
  recommended?: (string | Product)[]
  recommendedOnly?: boolean
  /** Automatic suggestions hidden by staff for this product */
  recommendedHidden?: (string | Product)[]
  stock: number
  lowStockThreshold: number
  specs: Record<string, string>
  /** Spec form picked for this product; empty = from its category. */
  specTemplate?: string
  /** Products sold as options of the same model share this id. */
  variantGroup?: string
  /** "Complete your setup" only: what this suggestion is (mouse, usb-hub…) */
  setupKind?: string
  /** Admin → Complete your setup: why it is suggested (together, compatible, gaming, bestseller, featured, fits) */
  setupWhy?: string
  /** "Similar products" chosen in Admin (ids, in order); empty = automatic */
  similar?: string[]
  /** Spec keys that differ between the variants (e.g. ram_gb, storage). */
  variantAttributes?: string[]
  /** Short option summary, e.g. "16 GB · 512 GB". */
  variantLabel?: string
  /** Every product of the group, this one included (shop: active ones only). */
  variants?: ProductVariant[]
  tags: string[]
  /** "Pick your setup" pages it shows on; none = by its category */
  setups?: string[]
  isFeatured: boolean
  isCarousel?: boolean
  isActive: boolean
  averageRating: number
  reviewCount: number
  soldCount: number
  createdAt?: string
  updatedAt?: string
}

export interface ProductFilters {
  page?: number
  limit?: number
  sort?: string
  q?: string
  category?: string
  brand?: string
  minPrice?: number
  maxPrice?: number
  featured?: boolean
  carousel?: boolean
  inStock?: boolean
  /** Deals: an old price above the price */
  onSale?: boolean
  /** Only these products (comma separated ids, 48 at most) */
  ids?: string
  /** "Pick your setup": gaming | study | work | creator */
  setup?: string
  isActive?: boolean
  admin?: boolean
  condition?: ProductCondition
  /** Admin: home | deals | none */
  placement?: string
}

export type OrderStatus =
  | 'pending'
  | 'no_answer'
  | 'confirmed'
  /** Legacy alias of confirmed */
  | 'processing'
  | 'shipped'
  | 'delivery_failed'
  | 'rescheduled'
  | 'delivered'
  | 'return_requested'
  | 'return_in_transit'
  | 'partially_returned'
  | 'returned'
  | 'cancelled'

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

/** Paid before the order is confirmed; the rest of the total is paid on delivery. */
export interface OrderDeposit {
  amount: number
  source: 'products' | 'admin'
  status: 'pending' | 'received'
  receivedAt?: string
  /** What the customer reported after paying; staff still checks it and marks it received */
  payment?: DepositPaymentReport
  /** Proof photos added by staff */
  proofs?: DepositProofRef[]
  /** Admin: payment options shown to this customer (empty = all visible) */
  methodIds?: string[]
  /** Transfer fees the shop covers, taken off what the courier collects */
  feeCredit?: number
  /** Customer: your payment details, sent only while this deposit is awaited */
  paymentOptions?: { methods: DepositMethod[]; instructions: string }
}

export interface DepositProofRef {
  id: string
  addedAt: string
  addedByName?: string
}

export interface DepositPaymentReport {
  methodId: string
  methodName: string
  /** Name on the transfer / slip */
  payerName?: string
  senderPhone?: string
  /** When it was paid (YYYY-MM-DD or YYYY-MM-DDTHH:mm) */
  paidOn?: string
  /** What the customer says they sent, and the transfer fees */
  amountSent?: number
  fee?: number
  /** Agency / city / ATM where they paid */
  place?: string
  /** ATM cardless withdrawal codes */
  codes?: { label: string; value: string }[]
  reference?: string
  note?: string
  hasReceipt: boolean
  reportedAt: string
  /** customer = sent from their order page; staff = recorded in admin */
  source?: 'customer' | 'staff'
}

export type DepositMethodType = 'bank' | 'cashplus' | 'wafacash' | 'barid' | 'atm' | 'other'

/** A way to pay a deposit, set in Admin → Settings */
export interface DepositMethod {
  id: string
  type: DepositMethodType
  name: string
  holder: string
  account: string
  note: string
  /** Customer steps, one per line, with {customer} {amount} {receiver} {account} {method} {order}; empty = default steps */
  steps?: string
  /** Shown to customers asked for a deposit (default on) */
  visible?: boolean
  /** ATM cardless withdrawal: labels of the codes the customer sends (max 4) */
  codeLabels?: string[]
  /** Transfer fees, shown to the customer */
  fees?: string
}

export interface OrderItem {
  product: string | Product
  name: string
  image?: string
  sku: string
  /** Charged per unit (after any wholesale discount) */
  price: number
  qty: number
  /** Catalog price per unit when ordered */
  listPrice?: number
  /** Condition of the listing when ordered */
  condition?: ProductCondition
  serials?: string[]
  /** Units registered as returned */
  returnedQty?: number
}

export interface OrderRefund {
  amount: number
  reason: string
  itemsReturned?: boolean
  at: string
  by?: { _id: string; name: string } | string
}

export interface OrderTimeline {
  status: OrderStatus
  note?: string
  /** Delivery issue code */
  reason?: string
  /** Staff only */
  staffNote?: string
  /** Staff-only audit step */
  internal?: boolean
  at: string
  by?: { _id: string; name: string } | string
}

export interface OrderContactAttempt {
  channel: 'call' | 'whatsapp' | 'sms' | 'email'
  outcome: 'reached' | 'no_answer' | 'busy' | 'wrong_number' | 'switched_off' | 'message_sent'
  note?: string
  at: string
  by?: { _id: string; name: string } | string
}

export interface OrderPricing {
  subtotal: number
  discount: number
  shipping: number
  tax: number
  total: number
}

/** Track order with the phone only: masked number, status, date, item count (law 09-08: no
 * products, prices, city, name or address — the order number opens the full view) */
export interface PhoneOrderMatch {
  orderRef: string
  orderStatus: OrderStatus
  createdAt: string
  rescheduledFor?: string
  itemCount: number
}

export interface Order {
  _id: string
  orderNumber: string
  user: User | string
  items: OrderItem[]
  pricing: OrderPricing
  coupon?: { code: string; couponId?: string }
  shippingAddress: Address
  paymentMethod: 'cod'
  paymentStatus: PaymentStatus
  channel?: 'retail' | 'wholesale'
  /** Where it came from: website checkout, or entered by staff (see lib/orderOrigin.ts) */
  origin?: string
  wholesaleTier?: { id: string; name: string; discountPercent: number }
  refunds?: OrderRefund[]
  deposit?: OrderDeposit
  orderStatus: OrderStatus
  timeline: OrderTimeline[]
  contactAttempts?: OrderContactAttempt[]
  deliveryIssue?: { reason: string; note?: string; at: string }
  deliveryAttempts?: number
  rescheduledFor?: string
  deliveredAt?: string
  customerNote?: string
  adminNote?: string
  stockReserved?: boolean
  stockDispatched?: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateOrderPayload {
  items: { productId: string; qty: number }[]
  shippingAddress: Omit<Address, '_id' | 'isDefault'> & { isDefault?: boolean }
  couponCode?: string
  customerNote?: string
  email?: string
  password?: string
  /** Tracking link the customer came through (Admin → Ads & social media) */
  utm?: { source?: string; medium?: string; campaign?: string }
}

export interface CreateOrderResult {
  order: Order
  receiptToken?: string
  user?: User
  accessToken?: string
}

export interface Coupon {
  _id: string
  code: string
  /** price: a special price on chosen products */
  type: 'percent' | 'fixed' | 'price'
  value: number
  /** type "price": the special unit price per product (product is filled in the admin list) */
  productPrices?: { product: string | { _id: string; name: string; price: number }; price: number }[]
  minOrder: number
  maxUses: number
  /** 0 = no limit */
  perCustomerLimit?: number
  usedCount: number
  startsAt?: string
  expiresAt?: string
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

export interface CouponValidation {
  valid?: boolean
  discount: number
  code?: string
  coupon?: Coupon
  message?: string
}

export interface NotificationsPayload {
  items: Notification[]
  unread: number
}

export interface StoreSettings {
  _id?: string
  storeName: string
  currency: string
  shippingFlatRate: number
  freeShippingMin: number
  shippingByCity?: { city: string; rate: number }[]
  taxRate: number
  supportEmail: string
  /** Settings → Contact & business ('' = built-in number / not shown) */
  siteContact?: import('@/lib/siteContact').SiteContact
  /** Settings → General → Store identity: logo ('' = built-in) and slogan per language ('' = built-in) */
  branding?: { logo: string; tagline: { en: string; fr: string; ar: string } }
  /** Settings → Tracking codes ('' = not loaded) */
  tracking?: { metaPixelId: string; tiktokPixelId: string; gaMeasurementId: string }
  /** Public settings only: false when the shop cannot send emails (no Resend key) */
  emailEnabled?: boolean
  codEnabled: boolean
  depositInstructions?: string
  depositMethods?: DepositMethod[]
  emailNotifications?: Partial<Record<EmailEvent, boolean>>
  emailMessages?: Partial<Record<EmailMessageEvent, string>>
  wholesaleTiers?: WholesaleTier[]
  customerSegments?: SegmentSettings
  inventoryStatuses?: InventoryStatusDef[]
  inventoryLocations?: string[]
  requireInspection?: boolean
  notifyStaffLoginEmail?: boolean
  pageHeroProducts?: Partial<Record<HeroPage, string>>
  /** Home page deals (product ids, max 4, in order). Empty: automatic. */
  homeDeals?: string[]
  /** Home sections chosen by staff: deals, new, budget-small, budget-mid, budget-high (missing = automatic) */
  homeRows?: Partial<Record<string, string[]>>
  /** Shop page header product per category: address → product id, or 'none' (the photo) */
  categoryHeroes?: Record<string, string>
}

export type HeroPage = 'home' | 'shop' | 'services' | 'contact'

/** Automatic emails the admin can switch on/off (mirrors backend EMAIL_EVENTS). */
export type EmailEvent =
  | 'orderPlaced'
  | 'orderConfirmed'
  | 'orderShipped'
  | 'orderDelivered'
  | 'orderCancelled'
  | 'depositRequested'
  | 'depositReceived'
  | 'staffNewOrder'
  | 'securityAlerts'

/** Customer emails that can carry a custom message and be test-sent. */
export type EmailMessageEvent = Exclude<EmailEvent, 'staffNewOrder' | 'securityAlerts'>

export interface Notification {
  _id: string
  user: string
  type: string
  title: string
  message: string
  link?: string
  isRead: boolean
  createdAt: string
}

/** Counts for the admin shell and dashboard (no money totals — see SalesAnalytics). */
export interface DashboardStats {
  todayOrders: number
  todayOrderValue: number
  orderCount: number
  pendingOrders: number
  attentionOrders?: number
  customerCount: number
  productCount: number
  activeProducts: number
  /** 1..alert level units left (Inventory page rule). */
  lowStock: number
  /** Nothing left to sell. */
  outOfStock: number
  unreadMessages: number
  recentOrders: Order[]
  ordersByStatus: Record<string, number>
  lowStockProducts: (Pick<Product, '_id' | 'name' | 'sku' | 'stock' | 'slug' | 'images' | 'isActive' | 'variantLabel'> & {
    lowStockThreshold?: number
  })[]
}

export type SalesRange = 7 | 14 | 30 | 90 | 180 | 365

export interface SalesTotals {
  /** Net sales of delivered, not fully refunded orders (items − coupons − refunds, no shipping). */
  revenue: number
  /** Orders placed (not cancelled). */
  orders: number
  orderValue: number
  /** Delivered, not fully refunded orders. */
  completedOrders: number
  avgOrderValue: number | null
  /** Null when hidden (no "reports" permission) or when a sale has no cost recorded. */
  profit: number | null
  salesMissingCost: number
}

export interface SalesAnalytics {
  range: SalesRange
  timezone: string
  from: string
  to: string
  series: { date: string; revenue: number; sales: number; orders: number; orderValue: number }[]
  totals: SalesTotals
  previous: SalesTotals & { from: string; to: string }
  topProducts: { productId: string; name: string; slug?: string; image?: string; exists: boolean; units: number; revenue: number }[]
  profitVisible: boolean
}

/** Admin → Analytics: SalesAnalytics plus breakdowns for the same period. */
export interface AnalyticsReport extends SalesAnalytics {
  status: { status: string; orders: number; value: number }[]
  cancellationRate: number | null
  channels: { channel: string; sales: number; revenue: number }[]
  cities: { city: string; orders: number; value: number }[]
  weekdays: { day: string; orders: number; value: number }[]
  refunds: { amount: number; orders: number }
  conditions: { condition: string; units: number; revenue: number }[]
  categories: { categoryId: string | null; name: string; units: number; revenue: number }[]
  customers: { buyers: number; returning: number; firstTime: number; guests: number; newAccounts: number; newAccountsPrev: number }
}

export type ProfitOrderKind = 'sale' | 'failed' | 'open' | 'cancelled'
export type ExpenseCategory = 'ads' | 'packaging' | 'delivery' | 'rent' | 'salaries' | 'tools' | 'other'

export interface ProfitTotals {
  /** Money received minus money given back after deliveries */
  moneyIn: number
  sales: number
  salesValue: number
  /** After a delivery, on the day it happened: money given back, products back in stock, stock written off */
  refundsAfterSale: number
  stockBack: number
  writeOffs: number
  adjustmentsMissingCost: number
  productCost: number
  delivery: number
  fees: number
  other: number
  shippingCharged: number
  refunds: number
  failed: number
  failedLoss: number
  orderProfit: number
  expenses: number
  netProfit: number
  margin: number | null
  salesMissingCost: number
  open: number
  openValue: number
}

export interface ProfitOrderRow {
  id: string
  orderNumber: string
  day: string
  createdAt: string
  status: OrderStatus
  kind: ProfitOrderKind
  customer: string
  city: string
  total: number
  shippingCharged: number
  refunded: number
  moneyIn: number
  productCost: number
  missingCost: boolean
  delivery: number
  deliveryIsDefault: boolean
  fees: number
  other: number
  note: string
  profit: number
  origin?: string
}

/** Admin → Profit */
export interface ProfitAdjustment {
  day: string
  type: 'refund' | 'returned' | 'write-off'
  amount: number
  orderId?: string
  orderNumber?: string
  label: string
  missingCost?: boolean
}

export interface ProfitReport {
  range: SalesRange
  timezone: string
  from: string
  to: string
  courierCosts: { delivered: number; returned: number }
  totals: ProfitTotals
  orders: ProfitOrderRow[]
  /** Refunds, products back and write-offs of the period, newest first */
  adjustments?: ProfitAdjustment[]
  products: {
    productId: string
    name: string
    slug?: string
    image?: string
    exists: boolean
    units: number
    revenue: number
    cost: number
    profit: number
    margin: number | null
    missingCost: boolean
    costPrice: number | null
  }[]
  expenses: { id: string; label: string; category: ExpenseCategory; amount: number; day: string; note: string }[]
  expensesByCategory: { category: ExpenseCategory; amount: number }[]
  /** Finished orders per source (website, Instagram, the shop…) */
  bySource?: { origin: string; sales: number; moneyIn: number; profit: number; open: number }[]
  productsWithoutCost: { productId: string; name: string; slug: string; sku?: string; price: number; image?: string }[]
}

/** Admin → Profit → Product costs */
export interface ProductCostSheet {
  courierCosts: { delivered: number; returned: number }
  missingCount: number
  page: number
  limit: number
  total: number
  items: {
    productId: string
    name: string
    sku?: string
    slug: string
    category: string
    image?: string
    isActive: boolean
    stock: number
    price: number
    costPrice: number | null
    delivery: number | null
    other: number | null
  }[]
}

export interface ProfitSummary {
  range: SalesRange
  current: ProfitTotals
  previous: ProfitTotals
}

/** Contact form "writing as a business" */
export interface ContactBusiness {
  company: string
  ice?: string
  quantity?: string
  city?: string
  invoice?: boolean
}

export interface ContactInboxMessage {
  _id: string
  name: string
  email: string
  subject: string
  message: string
  orderNumber?: string
  phone?: string
  business?: ContactBusiness
  status: 'new' | 'read' | 'archived'
  createdAt: string
}

export interface NewsletterSub {
  _id: string
  email: string
  isActive: boolean
  createdAt: string
}

/** Admin → Inbox → Newsletter: a newsletter already sent (or still sending: `left` > 0) */
export interface NewsletterCampaign {
  _id: string
  subject: string
  message: string
  products: string[]
  sent: number
  failed: number
  sentBy: string
  createdAt: string
  finishedAt?: string
  left: number
}

export interface NewsletterOverview {
  subscribers: number
  unsubscribed: number
  batch: number
  maxProducts: number
  emailReady: boolean
  campaigns: NewsletterCampaign[]
}

export interface NewsletterDraft {
  subject: string
  message: string
  productIds?: string[]
}

export interface NewsletterSendResult {
  campaignId: string
  sentNow: number
  sent: number
  left: number
}

export type PushTranslations = Partial<Record<'en' | 'fr' | 'ar', { title: string; body: string }>>

export interface PushCampaign {
  _id: string
  title: string
  body: string
  translations?: PushTranslations
  url?: string
  image?: string
  sentByName?: string
  targeted: number
  delivered: number
  failed: number
  removed: number
  clicks?: number
  createdAt: string
}

export interface PushSendPayload {
  title: string
  body: string
  url?: string
  image?: string
  translations?: PushTranslations
}

export interface PushOverview {
  configured: boolean
  subscribers: number
  myDevices: number
  byLocale: Partial<Record<'en' | 'fr' | 'ar', number>>
  campaigns: PushCampaign[]
}

export interface CartItem {
  productId: string
  slug: string
  name: string
  image?: string
  price: number
  qty: number
  stock: number
  sku: string
}

export interface UploadResult {
  url: string
  publicId?: string
}

/** An email written by staff from the admin Emails page. */
export interface SentEmail {
  _id: string
  to: string
  subject: string
  message: string
  order?: string
  orderNumber?: string
  sentBy?: { _id: string; name?: string; email?: string } | string
  status: 'sent' | 'failed'
  createdAt: string
}

/* ---------- Customer management (admin) ---------- */

export interface WholesaleTier {
  id: string
  name: string
  discountPercent: number
}

export interface SavedSegment {
  id: string
  name: string
  filters: Record<string, string | number>
}

export interface SegmentSettings {
  newDays: number
  inactiveDays: number
  highSpendMin: number
  highProfitMin: number
  saved: SavedSegment[]
}

export type SegmentKey =
  | 'new'
  | 'repeat'
  | 'high-spend'
  | 'high-profit'
  | 'inactive'
  | 'wholesale'
  | 'wholesale-pending'
  | 'outstanding'

export type CustomerAccountStatus = 'active' | 'disabled' | 'unverified' | 'wholesale-pending'

/** Sales figures for a set of orders. Profit fields are null when cost data is missing or hidden. */
export interface SalesBlock {
  orders: number
  completedOrders: number
  grossSales: number
  wholesaleDiscounts: number
  couponDiscounts: number
  refunds: number
  netSales: number
  cogs: number
  ordersMissingCost: number
  grossProfit: number | null
  margin: number | null
  averageOrderValue: number | null
  profitPerOrder: number | null
}

export interface CustomerMetrics {
  orders: { total: number; completed: number; open: number; cancelled: number; refunded: number; partiallyRefunded: number }
  sales: SalesBlock & { totalOrderValue: number; completedOrderValue: number; shippingCollected: number }
  channels: { retail: SalesBlock; wholesale: SalesBlock }
  payments: {
    totalPaid: number
    depositsReceived: number
    depositsAwaiting: number
    dueOnDelivery: number
    toCollect: number
    refunds: number
    codOrders: number
    methods: string[]
  }
  dates: { firstOrder: string | null; lastOrder: string | null; lastCompleted: string | null }
  /** False when the viewer lacks the "reports" permission (cost/profit removed). */
  profitVisible: boolean
}

export interface CustomerRow {
  _id: string
  customerId: string
  name: string
  email: string
  phone?: string
  companyName?: string
  customerType: CustomerType
  status: CustomerAccountStatus
  wholesaleStatus: WholesaleStatus
  tierName?: string
  isGuest: boolean
  /** Where the customer came from (lib/orderOrigin.ts) */
  source?: string
  registeredAt: string
  segments: SegmentKey[]
  metrics: CustomerMetrics
}

export interface CustomerListParams {
  page?: number
  limit?: number
  q?: string
  type?: CustomerType | ''
  /** Also 'guest' (ordered without an account) or 'account' (signed up) */
  status?: CustomerAccountStatus | 'guest' | 'account' | ''
  registeredFrom?: string
  registeredTo?: string
  from?: string
  to?: string
  activity?: 'ordered' | 'never' | 'active' | 'inactive' | ''
  minOrders?: number | string
  maxOrders?: number | string
  minNet?: number | string
  maxNet?: number | string
  minProfit?: number | string
  segment?: string
  source?: string
  sort?: 'spent' | 'net' | 'profit' | 'orders' | 'lastOrder' | 'registered' | 'name'
  dir?: 'asc' | 'desc'
}

export interface SummaryBlock {
  netSales: number
  grossProfit: number | null
  ordersMissingCost: number
  averageOrderValue: number | null
  completedOrders: number
  toCollect: number
  profitVisible: boolean
}

export interface CustomerSummary {
  counts: {
    total: number
    active: number
    retail: number
    wholesaleApproved: number
    wholesalePending: number
    newInPeriod: number | null
  }
  lifetime: SummaryBlock
  period: SummaryBlock | null
  segmentSettings: SegmentSettings
  wholesaleTiers: WholesaleTier[]
}

export interface BusinessInfo {
  companyName?: string
  contactName?: string
  email?: string
  phone?: string
  address?: string
  taxId?: string
}

export interface BillingAddress {
  fullName?: string
  line1?: string
  line2?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
  phone?: string
}

export interface CustomerTimelineEvent {
  at: string
  type: string
  title: string
  detail?: string
  orderId?: string
  orderNumber?: string
}

export interface CustomerProfileOrder {
  _id: string
  orderNumber: string
  createdAt: string
  orderStatus: OrderStatus
  paymentStatus: PaymentStatus
  channel: 'retail' | 'wholesale'
  origin?: string
  tierName?: string
  items: number
  total: number
  discount: number
  deposit: { amount: number; status: 'pending' | 'received' } | null
  refunded: number
  fullyRefunded: boolean
  completed: boolean
  lines?: { productId: string; name: string; image?: string; qty: number; price: number; returnedQty: number }[]
  history?: {
    kind: 'status' | 'payment' | 'refund'
    status?: OrderStatus
    note?: string
    staffNote?: string
    internal?: boolean
    amount?: number
    at: string
    by?: string
  }[]
}

export interface CustomerProfile {
  customer: {
    _id: string
    customerId: string
    name: string
    email: string
    phone?: string
    emailVerified?: boolean
    isActive: boolean
    isGuest?: boolean
    source?: string
    createdAt: string
    customerType?: CustomerType
    status: CustomerAccountStatus
    addresses: Address[]
    billingAddress?: BillingAddress
    business?: BusinessInfo
    adminNotes?: string
    wholesale?: {
      status: WholesaleStatus
      requestedType?: 'wholesale' | 'business'
      applicationMessage?: string
      requestedAt?: string
      reviewedAt?: string
      reviewedBy?: { name?: string } | string
      rejectionReason?: string
      tierId?: string
      paymentTerms?: string
    }
    tier: WholesaleTier | null
    segments: SegmentKey[]
    daysInactive: number
    inactive: boolean
    inactiveDays: number
  }
  lifetime: CustomerMetrics
  period: CustomerMetrics | null
  orders: CustomerProfileOrder[]
  refunds: (OrderRefund & { orderId: string; orderNumber: string })[]
  topProducts: { productId: string; name: string; qty: number; orders: number; spent: number; slug?: string }[]
  categories: { name: string; qty: number; spent: number }[]
  timeline: CustomerTimelineEvent[]
  wholesaleTiers: WholesaleTier[]
}

export interface CustomerUpdatePayload {
  name?: string
  phone?: string
  isActive?: boolean
  customerType?: CustomerType
  adminNotes?: string
  business?: BusinessInfo
  billingAddress?: BillingAddress | null
  tierId?: string
  paymentTerms?: string
}

export interface WholesaleReviewPayload {
  action: 'approve' | 'reject' | 'revoke'
  tierId?: string
  paymentTerms?: string
  reason?: string
  customerType?: 'wholesale' | 'business'
}

/** What a signed-in customer sees about their own wholesale account. */
export interface MyWholesale {
  customerType: CustomerType
  status: WholesaleStatus
  requestedType?: 'wholesale' | 'business'
  requestedAt?: string
  rejectionReason?: string
  paymentTerms?: string
  business?: BusinessInfo
  terms: WholesaleTerms | null
}

export interface WholesaleTerms {
  tierId: string
  tierName: string
  discountPercent: number
}

/* ---------- Inventory (admin) ---------- */

export type ProductCondition = 'new' | 'refurbished' | 'used'

/** Where units can be. 'custom:<id>' = an admin-defined holding status. */
export type InventoryBucket =
  | 'available'
  | 'reserved'
  | 'awaitingInspection'
  | 'returned'
  | 'defective'
  | 'underRepair'
  | 'writtenOff'
  | `custom:${string}`

export interface InventoryStatusDef {
  id: string
  name: string
}

export interface InventoryBuckets {
  available: number
  reserved: number
  awaitingInspection: number
  returned: number
  defective: number
  underRepair: number
  writtenOff: number
}

/** Counts and value for one product. value is null when the product has no cost price. */
export interface InventorySnapshot {
  buckets: InventoryBuckets
  custom: Record<string, number>
  physical: number
  sellable: number
  nonSellable: number
  uncostedUnits: number
  unitCost: number | null
  value: number | null
  defectiveValue: number | null
  lowStock: boolean
}

export interface InventoryRow extends InventorySnapshot {
  _id: string
  name: string
  sku: string
  slug: string
  price: number
  condition: ProductCondition
  serialTracking: boolean
  isActive: boolean
  category?: string
  location?: string
  lowStockThreshold: number
  image?: string
}

export interface InventoryQueryParams {
  page?: number
  limit?: number
  q?: string
  serial?: string
  condition?: ProductCondition | ''
  location?: string
  supplier?: string
  /** in-stock | low | out | awaiting | defective | repair | non-sellable */
  status?: string
  /** 'true' = active listings only, 'false' = inactive only */
  active?: 'true' | 'false' | ''
  /** category id */
  category?: string
  sort?: 'name' | 'available' | 'physical' | 'value' | 'nonSellable'
  dir?: 'asc' | 'desc'
}

export interface InventorySummary {
  units: {
    physical: number
    sellable: number
    nonSellable: number
    reserved: number
    awaitingInspection: number
    returned: number
    defective: number
    underRepair: number
    writtenOff: number
    refurbishedAvailable: number
    usedAvailable: number
    custom: (InventoryStatusDef & { units: number })[]
  }
  lowStockProducts: number
  value: {
    total: number
    uncostedUnits: number
    byCondition: Record<string, { units: number; value: number; uncostedUnits: number }>
    defective: number
  }
  reports: {
    writeOffs: { units: number; value: number; uncostedUnits: number }
    customerReturns: { units: number }
    repairs: { cost: number; open: number; closed: number; successRate: number | null }
    suppliers: { supplier: string; deliveries: number; units: number; faulty: number; defectRate: number | null; lastDelivery: string }[]
  }
  statuses: InventoryStatusDef[]
  locations: string[]
  requireInspection: boolean
}

export type MovementType =
  | 'supplier-receipt'
  | 'customer-return'
  | 'order-reservation'
  | 'order-dispatch'
  | 'reservation-release'
  | 'condition-change'
  | 'repair-transfer'
  | 'repair-completion'
  | 'listing-transfer'
  | 'stock-adjustment'
  | 'write-off'

export interface StockMovement {
  _id: string
  product: string | { _id: string; name: string; sku: string; condition?: ProductCondition }
  sku: string
  type: MovementType
  qty: number
  /** Bucket name, 'custom:<id>', or 'external' (outside the store) */
  from: string
  to: string
  fromAfter?: number
  toAfter?: number
  serials: string[]
  unitCost?: number
  reason: string
  order?: string
  orderNumber?: string
  receipt?: string
  customerReturn?: string
  repair?: string
  by?: { _id: string; name?: string } | string
  createdAt: string
}

export interface InventoryUnit {
  _id: string
  product: string
  serial: string
  /** a bucket name, 'custom:<id>', or 'sold' */
  status: string
  unitCost?: number
  location?: string
  receipt?: string
  order?: string
  warranty?: string
  notes?: string
  createdAt: string
}

export interface ReceiptLine {
  _id?: string
  product: string
  name: string
  sku: string
  qty: number
  unitCost?: number
  serials: string[]
  warranty?: string
  result: { available: number; defective: number; underRepair: number; awaitingInspection: number }
  faultNotes?: string
}

export interface SupplierReceipt {
  _id: string
  supplier: string
  reference?: string
  receivedAt: string
  location?: string
  notes?: string
  evidenceUrls: string[]
  lines: ReceiptLine[]
  by?: { _id: string; name?: string } | string
  createdAt: string
}

export interface ReceiptPayload {
  supplier: string
  reference?: string
  receivedAt?: string
  location?: string
  notes?: string
  evidenceUrls?: string[]
  lines: {
    productId: string
    qty: number
    unitCost?: number
    serials?: string[]
    warranty?: string
    /** bulk inspection counts; the rest stays "awaiting inspection" */
    result?: { available?: number; defective?: number; underRepair?: number }
    /** per-serial inspection for serial-tracked products */
    unitResults?: { serial: string; result: 'available' | 'defective' | 'underRepair' | 'awaitingInspection'; fault?: string }[]
    faultNotes?: string
  }[]
}

export type ReturnOutcome = 'restock-new' | 'used' | 'repair' | 'defective' | 'write-off'

export interface ReturnLine {
  _id: string
  product: string
  name: string
  sku: string
  qty: number
  serials: string[]
  reason: string
  conditionNote?: string
  assessed: { qty: number; outcome: ReturnOutcome; note?: string; targetProduct?: { _id: string; name: string; sku: string } | string; at: string }[]
}

export interface CustomerReturn {
  _id: string
  order: string
  orderNumber: string
  customer: { _id: string; name?: string; email?: string; phone?: string } | string
  returnedAt: string
  status: 'awaiting-assessment' | 'assessed'
  lines: ReturnLine[]
  createdAt: string
}

export interface ReturnPayload {
  returnedAt?: string
  lines: { productId: string; qty: number; serials?: string[]; reason: string; conditionNote?: string }[]
}

export interface AssessReturnPayload {
  lineId: string
  qty: number
  outcome: ReturnOutcome
  note?: string
  /** required for 'used': the Used listing of the same model */
  targetProductId?: string
  /** required for 'restock-new' on a New listing */
  meetsNewCriteria?: boolean
  serials?: string[]
}

export type RepairStatus =
  | 'awaiting-diagnosis'
  | 'awaiting-parts'
  | 'in-repair'
  | 'repair-completed'
  | 'qc-pending'
  | 'qc-passed'
  | 'qc-failed'

export interface RepairRecord {
  _id: string
  product: string
  name: string
  sku: string
  qty: number
  serial?: string
  source: 'receipt' | 'return' | 'stock'
  receipt?: string
  customerReturn?: string
  reportedFault: string
  diagnosis?: string
  status: RepairStatus
  cost: number
  technician?: string
  partsReplaced: string[]
  startedAt?: string
  completedAt?: string
  qcResult?: 'passed' | 'failed'
  qcNote?: string
  qcBy?: { _id: string; name?: string } | string
  finalStatus?: 'new' | 'refurbished' | 'used' | 'defective' | 'write-off'
  finalProduct?: { _id: string; name: string; sku: string; condition?: ProductCondition } | string
  closed: boolean
  history: { status: RepairStatus; note?: string; at: string; by?: { _id: string; name?: string } | string }[]
  createdAt: string
  updatedAt: string
}

/** Repair detail also lists the New / Refurbished / Used listings of the same model. */
export interface RepairDetail extends RepairRecord {
  listings: { _id: string; name: string; sku: string; condition?: ProductCondition }[]
}

export interface ListingRef {
  _id: string
  name: string
  sku: string
  condition?: ProductCondition
  stock: number
  isActive: boolean
  price: number
}

export interface ProductInventoryDetail extends InventorySnapshot {
  product: {
    _id: string
    name: string
    sku: string
    slug: string
    price: number
    condition: ProductCondition
    serialTracking: boolean
    isActive: boolean
    location?: string
    lowStockThreshold: number
    category?: string
    baseProduct?: string
    image?: string
  }
  /** serial-tracked products: units in stock without a registered serial */
  untrackedUnits: number
  units: InventoryUnit[]
  receipts: { _id: string; supplier: string; reference?: string; receivedAt: string; line?: ReceiptLine }[]
  returns: { _id: string; orderNumber: string; order: string; customer: { name?: string; email?: string } | string; returnedAt: string; status: CustomerReturn['status']; line?: ReturnLine }[]
  repairs: RepairRecord[]
  movements: StockMovement[]
  /** New / Refurbished / Used listings of the same model */
  listings: ListingRef[]
}

/** Admin → Complete your setup */
export interface SetupProductRef {
  _id: string
  name: string
  sku: string
  slug: string
  image: string
  price: number
  stock: number
  isActive: boolean
  category: string
}

export interface SetupListRow {
  _id: string
  name: string
  sku: string
  slug: string
  image: string
  category: string
  isActive: boolean
  total: number
  enabled: number
  fillWithAutomatic: boolean
  hidden: number
  off: boolean
  updatedAt: string
}

export interface SetupDetail {
  product: SetupProductRef
  items: { product: SetupProductRef; enabled: boolean }[]
  hidden: SetupProductRef[]
  fillWithAutomatic: boolean
  off: boolean
  automatic: { kind: string; wanted: { kind: string; available: number }[]; items: Product[] }
}
