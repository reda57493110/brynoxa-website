# Brynoxa — codebase index

E-commerce store for computers / gaming PCs / accessories. Cash-on-delivery only. Trilingual (en / fr / ar).

## Layout

| Path | What |
|---|---|
| `frontend/` | React 19 + Vite 8 + TS + Tailwind 4, React Query, Zustand, React Router 7, Framer Motion |
| `backend/` | Express 5 + Mongoose 8 + Zod, JWT auth (+ TOTP MFA), Resend email, web-push, Cloudinary/Mongo image storage |
| `api/` | Vercel serverless functions (CommonJS) that wrap the **compiled** backend (`backend/dist`) |
| `vercel.json` | Rewrites that fold many URL paths into a few functions, plus CSP/security headers. Functions run in `cdg1` (Paris), next to the MongoDB Atlas cluster (AWS Paris eu-west-3) — keep them in the same region |

## Commands

- `npm run dev` (root) — runs backend (`tsx watch`, port 5000) and frontend (Vite, 5173) together
- `npm run install:all` — install root + backend + frontend
- Backend: `cd backend && npx tsc --noEmit` (type check), `npm run build` → `backend/dist`
- Frontend: `cd frontend && npx tsc -b --noEmit`, `npm run lint` (oxlint), `npm run build`
- Database backups: `.github/workflows/backup.yml` — nightly `mongodump` of `MONGODB_URI`, encrypted with `BACKUP_PASSPHRASE` (both GitHub repository secrets; the repo is public, so never store an unencrypted copy), kept 30 days as run artifacts. Restore: `docs/BACKUPS.md`.
- `npm test` (root) — builds the backend, then runs `tests/*.test.cjs` (Node test runner, against `backend/dist` and `api/` with faked database calls) and `tests/*.test.mts` (shop vs server money rules, via tsx). Helpers in `tests/_helpers.cjs`. GitHub Actions runs it on every push (`.github/workflows/tests.yml`). Add a test when fixing a bug or changing a rule.

## Backend (`backend/src`)

- `app.ts` — `getApp()` builds the Express app once; DB connect + `bootstrap.ts` (admin seeding from `ADMIN_EMAIL`/`ADMIN_PASSWORD`) run lazily on first request. `server.ts` is the local entry.
- `routes/` — `auth.routes.ts`, `catalog.routes.ts` (products, categories, brands, images, complete-your-setup), `commerce.routes.ts` (orders, coupons, wishlist, notifications, admin, profit, push, contact, newsletter, settings), `customer.routes.ts` (customers, refunds, wholesale, Admin → Business: business customers + suppliers — `services/business.service.ts`, `models/Supplier.ts`; supplier cards matched to stock receipts by `supplierKey` name, a rename follows on past receipts, costs only via `canSeeCosts`), `inventory.routes.ts` (stock, receipts, returns, repairs), `social.routes.ts` (Admin → Social media: followers / posts typed by staff per platform and day — `SocialSnapshot` — growth chart, shortcuts to Meta Business Suite / TikTok Studio; no connection to the platforms), `ads.routes.ts` (Admin → Ads & campaigns: campaigns, spending saved as "ads" expenses so Profit counts it, orders credited by `utm_campaign`), all under `/api/v1`. Reviews were removed (the `Review` model and old data remain).
- `controllers/` → `services/` (business logic) → `models/` (Mongoose). Validation schemas in `validators/schemas.ts`.
- `permissions.ts` — staff role/permission definitions (mirrored in `frontend/src/lib/permissions.ts`).
- Mirrored by hand in `frontend/src/lib/` — keep both copies in sync: `utils/shipping.ts` (free shipping is checked after the coupon), `utils/orderStatus.ts`, `utils/deposit.ts`, `utils/depositSteps.ts`, `utils/branding.ts` ↔ `lib/brand.ts` (Settings → General → Store identity: name, logo, slogan; `translate()` and legal pages swap the built-in name via `withBrand`, emails via `brandEmail` in `sendEmail` — write new texts with "Brynoxa" or use `brandName()`), `utils/siteContact.ts` (Settings → Contact & business: numbers, social pages, legal details; the shop applies them through `lib/site.ts` `applySiteSettings` / `useSiteContactSync` in the layouts — read `CONTACT` / `LEGAL` / `SOCIAL_LINKS` when rendering, never copy them at load), `utils/adTracking.ts` (tracking links: the shop remembers utm_* 30 days and sends them with the order → `Order.marketing`), `utils/orderOrigin.ts` (where an order came from: website, or entered by staff in Admin → Orders → New order), `utils/searchWords.ts` (shop search: words meaning the same in EN / FR / Arabic / Darija — "screen" = "écran" = "شاشة" = monitor; a search with no exact match returns related products for the words that matched, with `meta.related`, shown by Shop and the search box), `utils/setups.ts` ("Pick your setup" at /setups: setups ticked on a product in admin, or by its category; `?setup=` on the products list).
- Newsletter (Admin → Inbox → Newsletter): `services/newsletter.service.ts` — subject, message, up to 6 products; preview, test to yourself, send to subscribers in groups of 100 (Resend batch; free plan ≈100 emails/day, "Continue sending" the next day, `lastCampaign` on each subscriber so nobody gets it twice; ≤3 new a day). Each email has a signed unsubscribe link (`/unsubscribe` page) + one-click List-Unsubscribe header (`POST /newsletter/unsubscribe`, Express via the catch-all).
- Fake-order protection: `services/phoneGuard.service.ts` (blocked numbers refused on both website order paths before an account is made, fails open; a number's history on each order page). Ad pixels: `utils/tracking.ts` ↔ `frontend/src/lib/analytics.ts` (Settings → Tracking codes; Meta / TikTok / GA ids only, loaded by `useTrackingSync` in the shop layout, never on admin or secret-key addresses; CSP in vercel.json allows their official hosts).
- "Continue with Google" (customers only): shop button `components/auth/GoogleSignIn.tsx` (Google Identity Services; client ID of Google Cloud project "brynoxa" built in on both sides, a Vercel `VITE_GOOGLE_CLIENT_ID` replaces it, `off` turns it off; allowed origins are set in Google Cloud → Clients) → `POST /auth/google` (Express route + `api/_lib/auth-routes/google.js`) → `services/googleAuth.service.ts` checks the ID token with Google's public keys (no extra library) → `signInWithGoogle` in auth.service (new account / guest becomes account / staff refused). CSP allows `accounts.google.com/gsi/`.
- Empty the test data (Admin → Security, owner only): `services/resetData.service.ts` — groups (products+stock, orders, customers+orders, expenses/ads, marketing, messages, history), owner password + the word EMPTY, never staff / categories / brands / coupons / settings; `GET|POST /admin/reset-data` (POST through Express, rate-limited). Make a backup first.
- Security helpers: `utils/blockedPasswords.ts`, `utils/tokenFreshness.ts` (tokens issued before a password change are refused), `utils/hideCosts.ts` (purchase costs only for owner/catalog), `utils/paymentDetailsAudit.ts`.
- Staff activity (Admin → Roles): every successful staff change is logged in `StaffAction` by the staff checks (`requireStaff` / `requirePermission` and `api/_lib/auth.js`), described by `utils/staffActions.ts` (add a rule there for new admin routes); order work comes from each order's timeline. Built in `services/staffActivity.service.ts`.
- Env: see `backend/.env.example` (`MONGODB_URI`, `CLIENT_URL`, JWT secrets and lifetimes, `MFA_ENCRYPTION_KEY`, Resend, VAPID keys, Cloudinary, admin creds).

## Serverless layer (`api/`)

- `api/index.js` — catch-all: passes the request to the full Express app (`getApp()(req, res)`).
- `api/v1/*.js` — hand-written handlers for hot paths (products, categories, orders, auth, admin, …). They parse `?__route=` / `?__resource=` set by `vercel.json` rewrites and `require('../../backend/dist/...')` services directly.
- `api/_lib/` — shared helpers: `mongo.js` (connection cache), `auth.js` (`requireStaff` etc.), `http.js` (`sendJson`, `sendError` — 5xx never leak details), `rateLimit.js` (MongoDB-backed limits, fail open), `paging.js` (page size ≤ 100), `multipart.js`, and `auth-routes/*` for the split auth function.
- Serverless writes must validate with the same zod schemas as Express (see `validated()` in `api/v1/admin.js` and `auth-routes/me.js`).
- **Gotcha:** changing a backend route may require updating the matching `api/v1/*.js` handler *and* `vercel.json` rewrites — local dev uses Express routes only, production uses these functions first.
- `api/sitemap.js` serves `/sitemap.xml`.

## Frontend (`frontend/src`)

- `app/router.tsx` — lazy routes; layouts in `app/layouts/` (Store, Auth, Admin). Guards in `features/auth/` (`ProtectedRoute`, `AdminRoute`).
- `pages/store/*` — Home, Shop, Category, ProductDetail, Search, Cart, Checkout, Compare, account pages, TrackOrder, Contact, Services, Legal, Help (Help Center at /help), Setups ("Pick your setup", /setups/:kind — the home "Grab your setup" button), auth pages.
- Help Center content: `lib/help/{en,fr,ar}.ts` — 5 step-by-step guides (order, pay, track, return, account) + short answers + FAQ, same ids in all three; Arabic is Moroccan Darija (also the `help.*` texts in `i18n/ar.ts`). Search (`lib/help/search.ts`): synonyms in EN/FR/Arabic/Darija (Arabic and Latin letters), typos, ranked; used by the Help Center and the "Ask anything" box of the Help button; no answer = WhatsApp with the question written in (`tests/help-ask.test.mts`); keep it short, describe only what the site really does, link to Terms / service pages instead of copying them. The Help button on every shop page (`components/help/HelpWidget`, store `helpStore`) opens the guide for the page (`lib/help/context.ts` `guideForPath`); `<HelpLink guide="…">` opens one from a page. `tests/help-guide.test.mts` checks the languages match and every link exists.
- Admin languages (EN / FR / Moroccan Darija, Top bar switch, kept per device): every admin screen reads its texts with `useAdminT()` / `at()` from `i18n/admin.ts`, which merges `i18n/adminText/*.ts` (one file per area, same keys in en / fr / ar — `tests/admin-lang-all.test.mts`). Names stored in data files follow the admin language (`currentAdminLang()` for lib/specs labels; shop texts like setup and accessory names through `useAdminShopTexts()`). Texts that reach customers (emails, push, slips, saved names) are not admin texts.
- `pages/admin/*` — Dashboard, Analytics, Profit (+ printable `ProfitReport`), Products/ProductForm, CompleteSetupAdmin, Inventory (+ Inventory* sub-pages), Orders/OrderDetail, DeliverySlips, Customers/CustomerProfile, Roles, Messages, Emails, Coupons, PushNotifications, Settings, Security.
- `api/*Api.ts` — axios wrappers on `api/client.ts` (bearer access token + CSRF-protected cookie refresh flow).
- `store/*` — Zustand stores (auth, cart, compare, wishlist, locale, theme, toast, whatsapp).
- `i18n/{en,fr,ar}.ts` + `hooks/useT.ts` — all UI strings; add keys to all three files.
- Language is in the address: English has no prefix (`/shop`), French / Arabic live under `/fr` and `/ar` (router basename from `lib/localePath.ts`, set in `themeInit.ts`; switching language reloads the page). `useSeo` adds canonical + hreflang; `api/sitemap.js` lists all three. Links inside the app need no prefix.
- Dates: `lib/format.ts` `formatDate` / `formatDateTime` follow the reader's language (shop: `<html lang>`; admin: `setDateLanguage` from i18n/admin). "Today" for forms and lists: `lib/moroccoDay.ts` (Morocco time, never `toISOString()`). Admin edit screens with unsaved changes: `hooks/useUnsavedGuard.ts` (tab close + in-site link clicks). The wishlist was removed (no page, no routes; the `Wishlist` model and old data stay; `api/v1/wishlist.js` now serves notifications only).
- `components/ui/` — design primitives; `components/product/` — catalog UI; `lib/` — helpers (format, image, analytics, site config, whatsapp).
- `public/sw.js` — service worker for push notifications.
- `public/preload.js` runs before the app: starts the landing page's code (file names written into index.html by the `routeChunks` plugin in `vite.config.ts`), its first API requests and its main photo. `api/client.ts` reuses those answers (same address, once, within 20 s). If a page changes what it requests first, update preload.js too (`tests/shop-speed.test.mts`).
- Env: `VITE_API_URL`, optional `VITE_GA_MEASUREMENT_ID`, `VITE_SITE_URL`.
