import { SETUP_IDS } from '../utils/setups';
import { z } from 'zod';
import { DELIVERY_ISSUES, ORDER_STATUSES } from '../utils/orderStatus';
import { MANUAL_ORDER_ORIGINS } from '../utils/orderOrigin';
import { SPEC_TEMPLATE_IDS } from '../utils/specs';
import { BLOCKED_PASSWORD_MESSAGE, isBlockedPassword } from '../utils/blockedPasswords';
import { AD_KINDS, AD_PLATFORMS } from '../utils/adTracking';
import { siteContactIssue, validCustomerPhone } from '../utils/siteContact';
import { cleanLogo } from '../utils/branding';
import { trackingIssue } from '../utils/tracking';
import { brandingIssue } from '../utils/branding';

/** Customers; staff accounts are held to 12 in auth.service. */
const CUSTOMER_PASSWORD_MIN = 6;
const customerPassword = z
  .string()
  .min(CUSTOMER_PASSWORD_MIN, `Password must be at least ${CUSTOMER_PASSWORD_MIN} characters`)
  .max(100)
  .refine((p) => !isBlockedPassword(p), BLOCKED_PASSWORD_MESSAGE);

/** A customer asking for a business account (at sign-up or from their account page) */
export const businessApplicationSchema = z.object({
  customerType: z.enum(['business', 'wholesale']).default('business'),
  companyName: z.string().trim().min(2).max(120),
  taxId: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  message: z.string().trim().max(1000).optional(),
});

/** Admin → Business: the owner makes an existing customer a business customer */
export const promoteBusinessSchema = businessApplicationSchema.omit({ message: true }).extend({
  contactName: z.string().trim().max(120).optional(),
  tierId: z.string().trim().min(1).max(24),
  paymentTerms: z.string().trim().max(200).optional(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: customerPassword,
  phone: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  /** "Register as a business": the account is created and the application waits for the owner */
  business: businessApplicationSchema.optional(),
});

/** "Continue with Google": the ID token Google's button gives */
export const googleSignInSchema = z.object({
  credential: z.string().trim().min(20).max(4096),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const mfaCodeSchema = z.object({
  code: z.string().trim().min(6).max(20),
  /** Setup only: the key shown on screen, to explain a mismatch */
  secret: z.string().trim().max(64).optional(),
});

export const mfaLoginSchema = z.object({
  mfaToken: z.string().min(20).max(2000),
  code: z.string().trim().min(6).max(20),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: customerPassword,
});

const oneTimeToken = z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid token');

export const emailSchema = z.object({
  email: z.string().trim().email(),
});

export const verifyEmailSchema = z.object({
  token: oneTimeToken,
});

/** Forgot password: the 6-digit code from the email (spaces allowed: "482 913") */
export const resetCodeSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().max(20).transform((v) => v.replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code')),
});

export const resetPasswordSchema = z.object({
  token: oneTimeToken,
  newPassword: customerPassword,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
});

/** Also the checkout delivery address: limits are generous so a real order is never refused. */
export const addressSchema = z.object({
  label: z.string().trim().max(40).default('Home'),
  fullName: z.string().trim().min(2).max(100),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().max(20).optional().default('00000'),
  country: z.string().trim().max(56).optional().default('MA'),
  phone: z.string().trim().min(5).max(30).refine(validCustomerPhone, 'Enter a full phone number, e.g. 06 12 34 56 78'),
  isDefault: z.boolean().optional(),
});

export const categorySchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(300).optional(),
  // Photo address (uploaded or pasted); empty = the built-in photo
  image: z.union([z.string().max(1000).regex(/^(https:\/\/|\/(?!\/))/), z.literal('')]).optional(),
  parent: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().optional(),
  specTemplate: z.union([z.enum(SPEC_TEMPLATE_IDS), z.literal(''), z.null()]).optional(),
});

export const brandSchema = z.object({
  name: z.string().trim().min(2).max(60),
  /** Uploaded through the admin only ('' = no logo) */
  logo: z.string().max(500).refine((v) => v === '' || cleanLogo(v) !== '', 'Upload the logo here').optional(),
  isActive: z.boolean().optional(),
});

/**
 * The same form for an edit: every field optional and no default filled in, so a field that is
 * not sent is left as it is (zod 4 would otherwise write e.g. an empty description, or the address
 * name "Home", over the saved value). Use this, never `.partial()`, for schemas with defaults.
 */
export function forUpdate<T extends z.ZodObject>(schema: T): ReturnType<T['partial']> {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => {
      const plain = field instanceof z.ZodDefault ? (field.unwrap() as z.ZodType) : (field as z.ZodType);
      return [key, plain.optional()];
    })
  );
  return z.object(shape) as unknown as ReturnType<T['partial']>;
}

/** A product's text in one more language (French or Arabic) */
const productTextSchema = z.object({
  description: z.string().trim().max(10000).optional(),
  shortDescription: z.string().trim().max(500).optional(),
});

/** Admin → Security → Empty the test data (owner only): groups, the owner's password, the word EMPTY */
export const resetDataSchema = z.object({
  groups: z.array(z.enum(['catalog', 'inventory', 'orders', 'customers', 'money', 'marketing', 'messages', 'history'])).min(1).max(8),
  password: z.string().min(1).max(200),
  confirm: z.string().max(20),
});

/** "Similar products" a staff member can choose for one product (frontend SimilarProducts / SimilarAdmin) */
export const MAX_SIMILAR = 8;

export const productSchema = z.object({
  name: z.string().min(2),
  sku: z.string().min(2),
  description: z.string().max(10000).optional().default(''),
  shortDescription: z.string().optional(),
  translations: z.object({ fr: productTextSchema.optional(), ar: productTextSchema.optional() }).optional(),
  category: z.string().min(1),
  brand: z.string().min(1),
  images: z
    .array(
      z.object({
        // Web images (Cloudinary…) or a path on this site; never javascript:/data: addresses
        url: z.union([
          z.string().max(2000).url().regex(/^https?:\/\//i, 'Image must be a web address'),
          z.string().max(500).regex(/^\/(?!\/)[^\s]*$/, 'Image must be a web address'),
        ]),
        publicId: z.string().optional(),
        alt: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .optional(),
  price: z.number().min(0),
  compareAtPrice: z.number().min(0).optional(),
  costPrice: z.number().min(0).nullable().optional(),
  deposit: z
    .object({ type: z.enum(['fixed', 'percent']), value: z.number().min(0) })
    .nullable()
    .optional(),
  recommended: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(12).optional(),
  recommendedOnly: z.boolean().optional(),
  /** "Similar products" shown on the product page, in this order (empty = automatic) */
  similar: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(MAX_SIMILAR).optional(),
  recommendedHidden: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(50).optional(),
  condition: z.enum(['new', 'refurbished', 'used']).optional(),
  conditionNote: z.string().trim().max(500).optional(),
  serialTracking: z.boolean().optional(),
  inventoryLocation: z.string().trim().max(80).optional(),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).optional(),
  specs: z.record(z.string().max(60), z.string().max(500)).optional(),
  specTemplate: z.union([z.enum(SPEC_TEMPLATE_IDS), z.literal(''), z.null()]).optional(),
  variantLabel: z.string().max(120).optional(),
  tags: z.array(z.string()).optional(),
  /** "Pick your setup" pages; [] = by its category */
  setups: z.array(z.enum(SETUP_IDS)).max(SETUP_IDS.length).optional(),
  isFeatured: z.boolean().optional(),
  isCarousel: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().int().min(1).max(99),
      })
    )
    .min(1)
    .max(50),
  shippingAddress: addressSchema,
  couponCode: z.string().max(64).optional(),
  customerNote: z.string().max(500).optional(),
  /** Creating an account at checkout; a guest orders with the phone only ('' = none) */
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  /** Optional: create / upgrade account at checkout */
  password: customerPassword.optional(),
  /** Tracking link the customer came through (utm_source / utm_medium / utm_campaign) */
  utm: z
    .object({
      source: z.string().max(100).optional(),
      medium: z.string().max(100).optional(),
      campaign: z.string().max(100).optional(),
    })
    .optional(),
});

const money = (max: number) => z.number().min(0).max(max);

/** Staff: an order from social media, the phone or the shop, entered in Admin → Orders. */
export const manualOrderSchema = z.object({
  origin: z.enum(MANUAL_ORDER_ORIGINS as [string, ...string[]]),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        qty: z.number().int().min(1).max(99),
        /** Agreed unit price; empty = the shop price */
        price: money(10_000_000).optional(),
      })
    )
    .min(1)
    .max(50),
  customer: z.object({
    /** Empty = "Guest TikTok" (the source) */
    fullName: z.union([z.string().trim().min(2).max(100), z.literal('')]).optional(),
    phone: z.string().trim().min(5).max(30),
    email: z.union([z.string().trim().email().max(160), z.literal('')]).optional(),
    city: z.string().trim().min(2).max(80),
    line1: z.union([z.string().trim().max(200), z.literal('')]).optional(),
  }),
  /** What the customer pays for delivery */
  shipping: money(100_000).default(0),
  /** Discount in DH off the products */
  discount: money(10_000_000).default(0),
  /** What the shop pays the courier (Profit); empty = the default courier price */
  deliveryCost: money(100_000).optional(),
  /** pending = to confirm, confirmed = agreed (stock reserved), delivered = sold and paid now */
  status: z.enum(['pending', 'confirmed', 'delivered']).default('pending'),
  adminNote: z.string().max(2000).optional(),
});

export const guestOrderReceiptSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid receipt token'),
});

/** Guest orders placed on this device, proven by their receipt key, moved into the signed-in account */
export const claimGuestOrdersSchema = z.object({
  receipts: z
    .array(z.object({ orderNumber: z.string().trim().min(6).max(40), receiptToken: z.string().regex(/^[a-f0-9]{64}$/) }))
    .min(1)
    .max(5),
});

export const trackOrderSchema = z.object({
  /** Empty: lost order number → the orders made with this phone (short view) */
  orderNumber: z.union([z.string().trim().min(6).max(40), z.literal('')]).optional(),
  phone: z.string().trim().min(8).max(30),
});

export const updateOrderItemsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().int().min(1).max(99),
      })
    )
    .min(1)
    .max(50),
});
export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum(ORDER_STATUSES),
  adminNote: z.string().max(5000).optional(),
  /** Shown to the customer on the order history. */
  note: z.string().max(500).optional(),
  /** Staff-only remark on the history step. */
  staffNote: z.string().max(1000).optional(),
  reason: z.enum(DELIVERY_ISSUES).optional(),
  rescheduledFor: z.string().max(40).optional(),
  /** Confirm although the deposit is not received yet (the order page asks first) */
  depositOverride: z.boolean().optional(),
});

/** Staff log a call / message to the customer. */
export const orderContactSchema = z.object({
  channel: z.enum(['call', 'whatsapp', 'sms', 'email']),
  outcome: z.enum(['reached', 'no_answer', 'busy', 'wrong_number', 'switched_off', 'message_sent']),
  note: z.string().max(500).optional(),
});

/** Staff: set the deposit amount (0 removes it) and/or mark it received. */
export const orderDepositSchema = z
  .object({
    amount: z.number().min(0).max(10_000_000).optional(),
    received: z.boolean().optional(),
    /** Staff records how the deposit was paid (method, payer name, reference) */
    /** Payment options this customer sees (empty = all visible ones) */
    methodIds: z.array(z.string().max(24)).max(8).optional(),
    /** Transfer fees the shop covers, taken off the amount collected on delivery */
    feeCredit: z.number().min(0).max(100_000).optional(),
    payment: z
      .object({
        methodId: z.string().max(24),
        payerName: z.string().trim().max(120).optional(),
        reference: z.string().trim().max(80).optional(),
        note: z.string().trim().max(300).optional(),
      })
      .optional(),
  })
  .refine((v) => v.amount !== undefined || v.received !== undefined || v.payment !== undefined || v.methodIds !== undefined || v.feeCredit !== undefined, {
    message: 'Nothing to update',
  });

export const couponSchema = z.object({
  code: z.string().min(3).max(32),
  type: z.enum(['percent', 'fixed', 'price']),
  value: z.number().min(0),
  /** type "price": the special unit price of each chosen product */
  productPrices: z
    .array(z.object({ product: z.string().regex(/^[a-f0-9]{24}$/i), price: z.number().min(0).max(10_000_000) }))
    .max(50)
    .optional(),
  minOrder: z.number().min(0).optional(),
  maxUses: z.number().int().min(0).optional(),
  perCustomerLimit: z.number().int().min(0).max(1000).optional(),
  startsAt: z.string().datetime().optional().or(z.string().optional()),
  expiresAt: z.string().datetime().optional().or(z.string().optional()),
  isActive: z.boolean().optional(),
});

export const validateCouponSchema = z.object({
  code: z.string().min(1).max(64),
  subtotal: z.number().min(0),
  /** The cart, for coupons with special prices on some products */
  items: z.array(z.object({ productId: z.string().max(40), qty: z.number().int().min(1).max(99) })).max(50).optional(),
});

/** Admin → Settings → Storage: the MongoDB plan size in MB (from 100 MB to 4 TB; 0 = back to the default). */
export const storageLimitSchema = z.object({
  limitMb: z.number().int().refine((n) => n === 0 || (n >= 100 && n <= 4_194_304), 'Enter a size between 100 MB and 4 TB'),
});

export const settingsSchema = z.object({
  storeName: z.string().optional(),
  currency: z.string().optional(),
  shippingFlatRate: z.number().min(0).optional(),
  freeShippingMin: z.number().min(0).optional(),
  shippingByCity: z
    .array(
      z.object({
        city: z.string().trim().min(2).max(80),
        rate: z.number().min(0).max(100_000),
      })
    )
    .max(200)
    .optional(),
  taxRate: z.number().min(0).max(100).optional(),
  supportEmail: z.string().email().optional(),
  /** Settings → General → Store identity: logo ('' = built-in) and slogan per language ('' = built-in) */
  branding: z
    .object({
      logo: z.string().max(500).optional(),
      tagline: z.object({ en: z.string().max(120), fr: z.string().max(120), ar: z.string().max(120) }).partial().optional(),
    })
    .superRefine((v, ctx) => {
      const issue = brandingIssue(v);
      if (issue) ctx.addIssue({ code: 'custom', message: issue });
    })
    .optional(),
  /** Settings → Tracking codes ('' = not loaded) */
  tracking: z
    .object({ metaPixelId: z.string().max(40), tiktokPixelId: z.string().max(40), gaMeasurementId: z.string().max(40) })
    .partial()
    .superRefine((v, ctx) => {
      const issue = trackingIssue(v);
      if (issue) ctx.addIssue({ code: 'custom', message: issue });
    })
    .optional(),
  /** Settings → Contact & business ('' = built-in number / not shown) */
  siteContact: z
    .object({
      whatsapp: z.string().max(40),
      phone: z.string().max(40),
      facebook: z.string().max(300),
      instagram: z.string().max(300),
      tiktok: z.string().max(300),
      youtube: z.string().max(300),
      businessName: z.string().max(120),
      address: z.string().max(300),
      ice: z.string().max(30),
      rc: z.string().max(60),
    })
    .partial()
    .superRefine((v, ctx) => {
      const issue = siteContactIssue(v);
      if (issue) ctx.addIssue({ code: 'custom', message: issue });
    })
    .optional(),
  depositInstructions: z.string().max(2000).optional(),
  depositMethods: z
    .array(
      z.object({
        id: z.string().max(24).optional(),
        type: z.string().max(20),
        name: z.string().max(60).optional(),
        holder: z.string().max(80).optional(),
        account: z.string().max(80).optional(),
        note: z.string().max(300).optional(),
        steps: z.string().max(1500).optional(),
        visible: z.boolean().optional(),
        codeLabels: z.array(z.string().max(40)).max(4).optional(),
        fees: z.string().max(160).optional(),
      })
    )
    .max(8)
    .optional(),
  emailNotifications: z.record(z.string(), z.boolean()).optional(),
  emailMessages: z.record(z.string(), z.string().max(1000)).optional(),
  inventoryStatuses: z
    .array(z.object({ id: z.string().max(24).optional(), name: z.string().trim().min(1).max(40) }))
    .max(20)
    .optional(),
  inventoryLocations: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  requireInspection: z.boolean().optional(),
  wholesaleTiers: z
    .array(z.object({ id: z.string().max(24).optional(), name: z.string().trim().min(1).max(40), discountPercent: z.number().min(0).max(90) }))
    .max(10)
    .optional(),
  customerSegments: z
    .object({
      newDays: z.number().int().min(1).max(3650).optional(),
      inactiveDays: z.number().int().min(1).max(3650).optional(),
      highSpendMin: z.number().min(0).optional(),
      highProfitMin: z.number().min(0).optional(),
      saved: z
        .array(z.object({ id: z.string().max(24).optional(), name: z.string().trim().min(1).max(40), filters: z.record(z.string(), z.union([z.string().max(60), z.number()])) }))
        .max(20)
        .optional(),
    })
    .optional(),
  notifyStaffLoginEmail: z.boolean().optional(),
  // Top banner of the home page: up to 8 products (frontend hooks/useHomeDeals.ts MAX_HOME_DEALS)
  homeDeals: z.array(z.string().max(24)).max(8).optional(),
  homeRows: z.record(z.string().max(20), z.array(z.string().max(24)).max(48)).optional(),
  /** Shop page header product per category: address → product id, 'none' or '' (automatic) */
  categoryHeroes: z.record(z.string().max(80), z.string().max(24)).optional(),
  pageHeroProducts: z
    .object({
      home: z.string().max(24).optional(),
      shop: z.string().max(24).optional(),
      services: z.string().max(24).optional(),
      contact: z.string().max(24).optional(),
    })
    .optional(),
});

/** Plain store settings saved by the serverless settings handler (the rest is sanitised there). */
export const settingsScalarsSchema = z
  .object({
    storeName: z.string().trim().min(1).max(60),
    currency: z.string().trim().min(1).max(8),
    shippingFlatRate: z.number().min(0).max(100_000),
    freeShippingMin: z.number().min(0).max(10_000_000),
    taxRate: z.number().min(0).max(100),
    supportEmail: z.union([z.string().trim().email(), z.literal('')]),
    notifyStaffLoginEmail: z.boolean(),
  })
  .partial();

/**
 * A settings save, checked the same way locally (Express) and on the live site (serverless): a
 * row that cannot be saved (tier without a name, discount over 90 %…) is refused with a message
 * instead of being dropped without a word. Plain values use the stricter rules above.
 */
export const settingsUpdateSchema = settingsSchema.merge(settingsScalarsSchema);

/** "wholesaleTiers.1.name: …" → "Wholesale tiers, row 2 — name: …" for the person saving. */
export function settingsIssueMessage(issue?: { path?: (string | number)[]; message?: string }) {
  const [field, row, ...rest] = issue?.path ?? [];
  const name = String(field ?? 'settings').replace(/([A-Z])/g, ' $1').toLowerCase();
  const where = typeof row === 'number' ? `${name[0].toUpperCase()}${name.slice(1)}, row ${row + 1}` : `${name[0].toUpperCase()}${name.slice(1)}`;
  const what = [typeof row === 'number' ? undefined : row, ...rest].filter((p) => p !== undefined).join('.');
  return `${where}${what ? ` — ${what}` : ''}: ${issue?.message || 'Invalid value'}`;
}

export const inventorySchema = z.object({
  stock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const contactSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(5000),
  /** Optional: the order the message is about, and a WhatsApp number to answer faster */
  orderNumber: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  /** "Writing as a business": the company, what it needs, whether it wants an invoice */
  business: z
    .object({
      company: z.string().trim().min(2).max(120),
      ice: z.string().trim().max(20).optional(),
      quantity: z.string().trim().max(80).optional(),
      city: z.string().trim().max(60).optional(),
      invoice: z.boolean().optional(),
    })
    .optional(),
});

export const newsletterSchema = z.object({
  email: z.string().email(),
});

/** Push services we accept endpoints from (Chrome/Edge/Firefox/Safari). */
const PUSH_HOST_PATTERN =
  /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/i;

const pushEndpointSchema = z
  .string()
  .url()
  .max(1000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && PUSH_HOST_PATTERN.test(url.hostname);
    } catch {
      return false;
    }
  }, 'Unsupported push endpoint');

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: pushEndpointSchema,
    keys: z.object({
      // A browser's real keys: P-256 public key (65 bytes) and 16-byte secret, base64url
      p256dh: z.string().regex(/^[A-Za-z0-9_-]{86,88}={0,2}$/, 'Invalid push key'),
      auth: z.string().regex(/^[A-Za-z0-9_-]{21,24}={0,2}$/, 'Invalid push key'),
    }),
  }),
  locale: z.enum(['en', 'fr', 'ar']).optional(),
  /** Links this browser to an order's customer so they get status updates (works for guests). */
  order: z
    .object({
      orderNumber: z.string().trim().min(6).max(40),
      token: z.string().regex(/^[a-f0-9]{64}$/i),
    })
    .optional(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().max(1000),
});

export const pushClickSchema = z.object({
  campaignId: z.string().regex(/^[a-f0-9]{24}$/i),
});

const pushTranslationSchema = z
  .object({
    title: z.string().trim().max(80).default(''),
    body: z.string().trim().max(240).default(''),
  })
  .optional();

export const pushSendSchema = z.object({
  translations: z
    .object({
      en: pushTranslationSchema,
      fr: pushTranslationSchema,
      ar: pushTranslationSchema,
    })
    .optional(),
  title: z.string().trim().min(2).max(80),
  body: z.string().trim().min(2).max(240),
  url: z
    .string()
    .trim()
    .max(300)
    .regex(/^\/(?!\/)/, 'Link must be a page on this site, starting with /')
    .optional()
    .or(z.literal('')),
  image: z.string().trim().url().max(500).startsWith('https://').optional().or(z.literal('')),
});

export const setUserRoleSchema = z.object({
  // Owner (admin) cannot be assigned via API — only hireable staff roles + customer (remove)
  role: z.enum(['customer', 'orders', 'catalog', 'support', 'marketing']),
});

/** Owner sets a staff member's password (Roles). */
export const staffPasswordSchema = z.object({
  password: z.string().min(12).max(100).refine((p) => !isBlockedPassword(p), BLOCKED_PASSWORD_MESSAGE),
});

export const createStaffUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email(),
  password: z.string().min(12).max(100).refine((p) => !isBlockedPassword(p), BLOCKED_PASSWORD_MESSAGE),
  role: z.enum(['orders', 'catalog', 'support', 'marketing']),
});

/** Query-string boolean: only "true"/"false" (z.coerce.boolean would turn "false" into true). */
const queryBool = z.preprocess((v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined), z.boolean().optional());

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  sort: z.string().optional(),
  q: z.string().optional(),
  category: z.string().optional(),
  brand: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  featured: queryBool,
  carousel: queryBool,
  inStock: queryBool,
  /** Deals: products with a crossed-out old price above the price */
  onSale: queryBool,
  /** Products by id (comma separated, 48 at most): home sections and setups chosen by staff */
  ids: z.string().max(1300).optional(),
  /** "Pick your setup": gaming | study | work | creator */
  setup: z.enum(SETUP_IDS).optional(),
  isActive: queryBool,
  condition: z.enum(['new', 'refurbished', 'used']).optional(),
});

export const emailTestSchema = z.object({
  type: z.enum([
    'orderPlaced',
    'orderConfirmed',
    'orderShipped',
    'orderDelivered',
    'orderCancelled',
    'depositRequested',
    'depositReceived',
  ]),
});

/** Staff email to one customer from the admin Emails page. */
export const manualEmailSchema = z.object({
  to: z.string().trim().email(),
  subject: z.string().trim().min(2).max(150),
  message: z.string().trim().min(2).max(5000),
  orderId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
});

const businessInfoSchema = z.object({
  companyName: z.string().trim().max(120).optional(),
  contactName: z.string().trim().max(120).optional(),
  email: z.union([z.string().trim().email().max(160), z.literal('')]).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  taxId: z.string().trim().max(60).optional(),
});

/** Staff edits on a customer (admin profile page). */
export const updateCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  isActive: z.boolean().optional(),
  customerType: z.enum(['retail', 'wholesale', 'business']).optional(),
  adminNotes: z.string().max(5000).optional(),
  business: businessInfoSchema.optional(),
  billingAddress: z
    .object({
      fullName: z.string().trim().max(120).optional(),
      line1: z.string().trim().max(200).optional(),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).optional(),
      postalCode: z.string().trim().max(20).optional(),
      country: z.string().trim().max(2).optional(),
      phone: z.string().trim().max(40).optional(),
    })
    .nullable()
    .optional(),
  tierId: z.string().max(24).optional(),
  paymentTerms: z.string().max(200).optional(),
});

export const wholesaleReviewSchema = z.object({
  action: z.enum(['approve', 'reject', 'revoke']),
  tierId: z.string().max(24).optional(),
  paymentTerms: z.string().max(200).optional(),
  reason: z.string().max(500).optional(),
  customerType: z.enum(['wholesale', 'business']).optional(),
});

/** Customer applying for a wholesale / business account from their account page. */

export const refundSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  reason: z.string().trim().min(3).max(300),
  itemsReturned: z.boolean().optional(),
});

/** Admin → order → "Return & refund" (a delivered sale undone in one step). */
export const returnRefundSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-f0-9]{24}$/i),
        qty: z.number().int().min(1),
        serials: z.array(z.string().trim().min(1).max(80)).max(500).optional(),
      })
    )
    .min(1)
    .max(50),
  reason: z.enum(['defective', 'wrong-item', 'changed-mind']),
  note: z.string().trim().max(250).optional(),
  amount: z.number().min(0).max(10_000_000),
  method: z.enum(['cash', 'transfer', 'other']),
  outcome: z.enum(['inspect', 'restock', 'write-off']),
});

/* ---------------- Inventory ---------------- */

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const bucket = z.string().regex(/^(available|reserved|awaitingInspection|returned|defective|underRepair|writtenOff|custom:[a-z0-9-]{1,24})$/);
const serialList = z.array(z.string().trim().min(1).max(80)).max(500).optional();

export const receiptSchema = z.object({
  supplier: z.string().trim().min(2).max(120),
  reference: z.string().trim().max(120).optional(),
  receivedAt: z.coerce.date().optional(),
  location: z.string().trim().max(80).optional(),
  notes: z.string().max(2000).optional(),
  evidenceUrls: z.array(z.string().url().max(500)).max(10).optional(),
  lines: z
    .array(
      z.object({
        productId: objectId,
        qty: z.number().int().min(1).max(100000),
        unitCost: z.number().min(0).optional(),
        serials: serialList,
        warranty: z.string().trim().max(200).optional(),
        result: z
          .object({
            available: z.number().int().min(0).optional(),
            defective: z.number().int().min(0).optional(),
            underRepair: z.number().int().min(0).optional(),
          })
          .optional(),
        unitResults: z
          .array(z.object({ serial: z.string().trim().min(1).max(80), result: z.enum(['available', 'defective', 'underRepair', 'awaitingInspection']), fault: z.string().max(300).optional() }))
          .max(500)
          .optional(),
        faultNotes: z.string().trim().max(500).optional(),
      })
    )
    .min(1)
    .max(100),
});

export const conditionChangeSchema = z.object({
  productId: objectId,
  from: bucket,
  to: bucket,
  qty: z.number().int().min(1).max(100000),
  serials: serialList,
  reason: z.string().trim().min(3).max(500),
  fault: z.string().trim().max(500).optional(),
});

export const stockAdjustmentSchema = z.object({
  productId: objectId,
  bucket,
  delta: z.number().int().min(-100000).max(100000),
  reason: z.string().trim().min(3).max(500),
  unitCost: z.number().min(0).optional(),
});

export const registerSerialsSchema = z.object({
  productId: objectId,
  bucket,
  serials: z.array(z.string().trim().min(1).max(80)).min(1).max(500),
  location: z.string().trim().max(80).optional(),
});

export const conditionListingSchema = z.object({
  condition: z.enum(['refurbished', 'used']),
  price: z.number().positive().optional(),
});

export const returnSchema = z.object({
  returnedAt: z.coerce.date().optional(),
  lines: z
    .array(
      z.object({
        productId: objectId,
        qty: z.number().int().min(1),
        serials: serialList,
        reason: z.string().trim().min(3).max(300),
        conditionNote: z.string().trim().max(500).optional(),
      })
    )
    .min(1)
    .max(50),
});

export const assessReturnSchema = z.object({
  lineId: objectId,
  qty: z.number().int().min(1),
  outcome: z.enum(['restock-new', 'used', 'repair', 'defective', 'write-off']),
  note: z.string().trim().max(500).optional(),
  targetProductId: objectId.optional(),
  meetsNewCriteria: z.boolean().optional(),
  serials: serialList,
});

export const repairUpdateSchema = z.object({
  status: z.enum(['awaiting-diagnosis', 'awaiting-parts', 'in-repair', 'repair-completed', 'qc-pending']).optional(),
  diagnosis: z.string().max(1000).optional(),
  cost: z.number().min(0).max(10000000).optional(),
  technician: z.string().max(120).optional(),
  partsReplaced: z.array(z.string().max(120)).max(30).optional(),
  note: z.string().max(500).optional(),
});

export const repairCompleteSchema = z.object({
  qcResult: z.enum(['passed', 'failed']),
  finalStatus: z.enum(['new', 'refurbished', 'used', 'defective', 'write-off']),
  targetProductId: objectId.optional(),
  qcNote: z.string().trim().max(500).optional(),
});

/** Customer: "I've paid the deposit" — method, reference and/or a receipt photo (data URL). */
export const depositPaymentSchema = z.object({
  methodId: z.string().max(24),
  payerName: z.string().trim().max(120).optional(),
  senderPhone: z.string().trim().max(30).optional(),
  paidOn: z.string().trim().max(20).optional(),
  amountSent: z.number().min(0).max(10_000_000).optional(),
  // Information for staff only (never taken off by itself); real transfer fees are a few dirhams
  fee: z.number().min(0).max(500).optional(),
  place: z.string().trim().max(120).optional(),
  codes: z.array(z.object({ label: z.string().max(40), value: z.string().trim().max(40) })).max(4).optional(),
  reference: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
  receipt: z.string().max(2_000_000).optional(),
});

/** Staff: a deposit proof photo as a data URL (resized in the browser). */
export const depositProofSchema = z.object({ image: z.string().min(30).max(2_000_000) });

/** Admin: preview "Complete your setup" for a product being created or edited (unsaved values). */
export const setupPreviewSchema = z.object({
  productId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  name: z.string().max(200).optional(),
  category: z.string().max(24).optional(),
  specTemplate: z.string().max(40).optional(),
  tags: z.array(z.string().max(60)).max(40).optional(),
  specs: z.record(z.string(), z.string().max(300)).optional(),
  picks: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(12).optional(),
  hidden: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(50).optional(),
});

/** Admin → Complete your setup: the picks of one main product, in order. */
export const setupSaveSchema = z.object({
  items: z
    .array(z.object({ productId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid product reference'), enabled: z.boolean() }))
    .max(12),
  fillWithAutomatic: z.boolean(),
  /** Automatic suggestions hidden for this product */
  hidden: z.array(z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid product reference')).max(50).optional(),
  /** Show no recommendations at all for this product */
  off: z.boolean().optional(),
});

/** Admin → Orders → Deposits & payments: your payment details (RIB, Cash Plus…) */
export const depositMethodsSchema = z.object({
  depositMethods: z
    .array(
      z.object({
        id: z.string().max(24).optional(),
        type: z.string().max(20),
        name: z.string().max(60).optional(),
        holder: z.string().max(80).optional(),
        account: z.string().max(80).optional(),
        note: z.string().max(300).optional(),
        steps: z.string().max(1500).optional(),
        visible: z.boolean().optional(),
        codeLabels: z.array(z.string().max(40)).max(4).optional(),
        fees: z.string().max(160).optional(),
      })
    )
    .max(8),
  depositInstructions: z.string().max(2000).optional(),
});

/** Admin → Social media → Update my numbers (accounts not connected) */
export const socialNumbersSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z
    .array(
      z.object({
        platform: z.enum(['facebook', 'instagram', 'tiktok']),
        followers: z.number().int().min(0).max(1_000_000_000),
        posts: z.number().int().min(0).max(1_000_000).optional(),
      })
    )
    .min(1)
    .max(3),
});


/** Admin: block a phone number from ordering on the website */
export const blockPhoneSchema = z.object({
  phone: z.string().trim().min(6).max(40),
  reason: z.string().trim().max(300).optional(),
});

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');

/** Admin → Ads & social media: a campaign (ad or free post). */
export const adCampaignSchema = z.object({
  name: z.string().trim().min(2).max(120),
  platform: z.enum(AD_PLATFORMS),
  kind: z.enum(AD_KINDS).optional(),
  /** Page the tracking link opens: a path of this shop ("/", "/shop", "/products/…") */
  landingPath: z
    .string()
    .trim()
    .max(300)
    .regex(/^\/(?!\/)[^\s]*$/, 'Start with / (a page of this shop)')
    .optional(),
  startDate: z.union([dayString, z.literal('')]).optional(),
  endDate: z.union([dayString, z.literal('')]).optional(),
  budget: z.number().min(0).max(10_000_000).optional(),
  notes: z.string().trim().max(1000).optional(),
  isActive: z.boolean().optional(),
});

/** Money spent on a campaign, one day. Saved as an "ads" expense, so it counts in Profit. */
export const adSpendSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  day: dayString,
  note: z.string().trim().max(300).optional(),
});

/** Admin → Inbox → Newsletter: a newsletter (preview, test, send) */
export const newsletterDraftSchema = z.object({
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
  productIds: z.array(objectId).max(6).optional(),
});

/** Admin → Business → Suppliers: a supplier card */
const supplierFields = {
  name: z.string().trim().min(1).max(120),
  contactName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.literal(''), z.string().trim().email().max(160)]).optional(),
  ice: z.string().trim().max(30).optional(),
  city: z.string().trim().max(60).optional(),
  address: z.string().trim().max(240).optional(),
  sells: z.string().trim().max(240).optional(),
  paymentTerms: z.string().trim().max(120).optional(),
  notes: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
};
export const supplierSchema = z.object(supplierFields);
export const supplierUpdateSchema = z.object({ ...supplierFields, name: supplierFields.name.optional() });

/** Deleting an order / customer / product: why (kept in Team history); for an order, what happens to each product's stock */
export const deleteWithReasonSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  stock: z.record(z.string().regex(/^[a-f0-9]{24}$/i), z.enum(['fine', 'issue', 'lost'])).optional(),
});
