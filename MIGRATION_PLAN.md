# Migration Plan: Sinar Berkah Unified Next.js Full-Stack Application

> **Scope:** In-place migration of `./sinarberkah-plato` (SvelteKit 3 frontend) consolidated with `./sinarberkah-backend` (SvelteKit 3 admin CMS & Neon/R2 API, read-only reference) into a single production-ready **Next.js 16 (App Router) + TypeScript + Drizzle ORM (Neon) + Better Auth + Cloudflare R2 + Tailwind CSS v4 + shadcn/ui** application deployed on Vercel Node.js Serverless (`sin1`).

---

## 1. Git Safety Protocol & Repository Hygiene

- **Base Branch:** `main` (verified via `git branch --show-current`)
- **Migration Branch (Phase 2):** `git checkout -b migrate/nextjs-fullstack`
- **Untracked Directory Handling:** Add `.zed/` to `.gitignore` (per user confirmation) before committing on the migration branch.
- **Read-Only Reference:** `./sinarberkah-backend` will **never** be modified or deleted.
- **Git History Preservation:** `.git/` in `./sinarberkah-plato` will remain completely untouched.
- **Runtime Constraint:** Package manager is **Bun** (`bun.lock`, Bun 1.4.5), while all Next.js runtime/server code strictly uses standard Node.js / Web APIs (zero `Bun.*` runtime APIs) for full Vercel Node.js Serverless compatibility.

---

## 2. Legacy File Disposition (Remove vs. Preserve)

### 2.1 Preserve & Migrate First (Before Any Deletion)

| Legacy Path (`./sinarberkah-plato`) | Target Path (Next.js) | Notes |
|---|---|---|
| `static/favicon.ico` | `public/favicon.ico` | Brand favicon |
| `static/images/hero-1.png` | `public/images/hero-1.png` | Hero slide 1 (LCP image) |
| `static/images/about-grinding.png` | `public/images/about-grinding.png` | Hero slide 2 + About photo 1 |
| `static/images/about-welding.webp` | `public/images/about-welding.webp` | Hero slide 3 + About photo 2 |
| `static/images/delivery-bg.png` | `public/images/delivery-bg.png` | Banner "Pengiriman Seluruh Indonesia" |
| `static/images/promo-bg.png` | `public/images/promo-bg.png` | Dark promo banner |
| `static/images/pattern-gallery.png` | `public/images/pattern-gallery.png` | Fallback pattern strip + `/gallery` OG image |
| `static/images/portfolio-1.png`, `portfolio-2.png`, `portfolio-3.png`, `22.jpg`, `33.jpg` | `public/images/*` | Preserved static gallery/brand assets |
| `.git/` | `.git/` | Untouched |
| `.env.local` | `.env.local` | Preserved locally (ignored by git) |
| `.gitignore` | `.gitignore` | Updated for Next.js (`.next/`, `out/`, `.env*`, `.zed/`) |
| `vercel.json` | `vercel.json` | Updated with `regions: ["sin1"]`, redirects (`/cart`, `/produk` -> `/products`), and daily cron `0 19 * * *` -> `/api/cron/cleanup-media` |

### 2.2 Remove (Svelte / Vite / Legacy Artifacts)

- **Build & Framework Configs:** `vite.config.ts`, `eslint.config.js` (replaced with Next.js flat ESLint config), `prettier.config.js` (remove `prettier-plugin-svelte`), `.svelte-kit/` (if present), `MIGRATION_NOTES.md` (old TanStack -> SvelteKit notes).
- **Svelte Source & Routes:** `src/app.html`, `src/app.d.ts`, `src/env.ts`, `src/routes/**` (all `+page.svelte`, `+page.server.ts`, `+layout.svelte`, `+error.svelte`, `+server.ts`), `src/lib/**` (all `.svelte` components and SvelteKit `$app/*` helpers), `src/styles/globals.css` (migrated to `src/app/globals.css`), `static/` (after copying all files to `public/`).
- **Legacy Tests/Scripts Coupling to SvelteKit/Vitest:** `test/**`, `playwright.config.ts`, `scripts/` (if Svelte-specific).
- **Reconfigured In-Place:** `package.json`, `tsconfig.json`, `bun.lock` (regenerated via `bun install`), `.env.example`, `README.md`.

---

## 3. Feature & Endpoint Mapping (Legacy -> Unified Next.js)

### 3.1 Public Website (`src/app/(public)/`)

| Legacy Route | Next.js App Router Route | Rendering & Data Source | Notes |
|---|---|---|---|
| `/` (`sinarberkah-plato`) | `src/app/(public)/page.tsx` | Server Component (cached/ISR via Drizzle direct query + `Suspense`) | Preserves all sections: Hero carousel (3 slides), About, Services, Delivery Banner, Portfolio Preview (6 items, marquee), Pattern Gallery Carousel (12 items, fallback strip), Promo Banner, Materials, Contact + Google Maps, `LocalBusiness` JSON-LD |
| `/products` (`?q=`) | `src/app/(public)/products/page.tsx` | Server Component + `ProductGrid` client search (`?q=` synced, max 100 chars) | Direct Drizzle query (`is_active = true`), `ItemList` JSON-LD, WhatsApp inquiry CTA per product |
| `/produk` & `/cart` | `next.config.ts` & `vercel.json` `308` permanent redirects -> `/products` | Permanent redirect | Exact parity with legacy redirects |
| `/portfolio` | `src/app/(public)/portfolio/page.tsx` | Server Component | Direct Drizzle query (`gallery_items` where `kind = 'portfolio'`) |
| `/gallery` | `src/app/(public)/gallery/page.tsx` | Server Component | Direct Drizzle query (`gallery_items` where `kind = 'pattern'`) |
| `/article` | `src/app/(public)/article/page.tsx` | Server Component (`robots: { index: false, follow: false }`) | Legacy backend had stub returning `[]`; retained with `noIndex: true` and empty state for URL parity |
| `/robots.txt` | `src/app/robots.ts` | Next.js Metadata Route | `Allow: /`, `Disallow: /admin`, `Disallow: /login`, `Sitemap: ${SITE_URL}/sitemap.xml` |
| `/sitemap.xml` | `src/app/sitemap.ts` | Next.js Metadata Route | Routes: `/`, `/portfolio`, `/gallery`, `/products` (excludes `/article`, `/admin`, `/login`) |
| `404` & Error Boundary | `src/app/not-found.tsx`, `src/app/error.tsx` | App Router error conventions | Bahasa Indonesia copy matching brand |

### 3.2 Authentication & Admin CMS (`src/app/login` & `src/app/admin`)

| Legacy Backend Route | Next.js Target | Notes |
|---|---|---|
| `/login` | `src/app/login/page.tsx` | shadcn/ui `Card` + email/password form + hidden `website` honeypot + Cloudflare Turnstile widget + Better Auth sign-in |
| `POST /api/auth/login` & `/logout` | `src/app/api/auth/[...all]/route.ts` + `src/actions/auth.ts` (Turnstile + honeypot + compound rate limit wrapper) | Better Auth (`drizzleAdapter`, `emailAndPassword.disableSignUp: true`, `nextCookies()` last) |
| `/admin` | `src/app/admin/page.tsx` | Overview stat cards (Produk, Portofolio, Galeri Pola, Kuota R2 terpakai), quick actions, recent updates |
| `/admin/products` (+ `/new`, `/[id]/edit`) | `src/app/admin/products/page.tsx` | Reusable `DataTable` (`@tanstack/react-table`: search, active filter, sort, pagination) + `Dialog`/`Sheet` create/edit form (`react-hook-form` + `zod`) + `AlertDialog` delete |
| `/admin/portfolio` (+ `/new`, `/[id]/edit`) | `src/app/admin/portfolio/page.tsx` | Reusable `DataTable` + `Dialog`/`Sheet` CRUD for `gallery_items` (`kind = 'portfolio'`) |
| `/admin/patterns` (+ `/new`, `/[id]/edit`) | `src/app/admin/patterns/page.tsx` | Reusable `DataTable` + `Dialog`/`Sheet` CRUD for `gallery_items` (`kind = 'pattern'`) |
| `/admin/storage` | `src/app/admin/storage/page.tsx` | R2 Bucket Quota Dashboard: progress bar (`Normal < 70%`, `Waspada 70–89%`, `Kritis >= 90%`), Full vs Thumb breakdown, Active vs Orphan (24h grace / ready to clean), non-secret config, paginated `media_objects` table + manual orphan cleanup trigger |

### 3.3 Internal & Public API Route Handlers (`src/app/api/`)

| Legacy Endpoint | Next.js Route Handler | Purpose & Parity |
|---|---|---|
| `GET /api/products/v1` | `src/app/api/products/v1/route.ts` | Backwards-compatible public JSON API (`RATE_LIMITS.publicRead`, CORS `ALLOWED_ORIGINS`) |
| `GET /api/products/v1/[id]` | `src/app/api/products/v1/[id]/route.ts` | Public single product lookup (`RATE_LIMITS.publicRead`, UUID guard) |
| `GET /api/gallery/v1` | `src/app/api/gallery/v1/route.ts` | Public pattern gallery JSON API (`RATE_LIMITS.publicRead`, CORS) |
| `GET /api/gallery/v1/portfolio` | `src/app/api/gallery/v1/portfolio/route.ts` | Public portfolio JSON API (`RATE_LIMITS.publicRead`, CORS) |
| `GET /api/health` | `src/app/api/health/route.ts` | DB ping health check (`RATE_LIMITS.health`: 30/min per IP) |
| `POST /api/upload` -> **Upgraded to Direct R2 Presigned PUT** | `src/actions/upload.ts` (`requestUploadPresign`, `confirmUpload`, `abortUpload`) + `POST /api/upload/presign` (optional API parity) | Eliminates Vercel 4.5 MB proxy limit; browser compresses to WebP (`full` + `thumb`), uploads directly to R2 via `PUT` with strict signed `ContentLength`/`ContentType` |
| `GET /api/cron/cleanup-media` | `src/app/api/cron/cleanup-media/route.ts` | Protected by `Authorization: Bearer ${CRON_SECRET}` (`timingSafeEqual`). Deletes R2 orphan pairs (`full` + `thumb`) older than 24h via `DeleteObjectCommand` (no `ListObjectsV2`) + prunes `media_objects` and expired `rate_limits` |
| `POST /api/revalidate` | Replaced internally by `revalidatePath()` / `revalidateTag()` in Server Actions; optional `src/app/api/revalidate/route.ts` retained with `REVALIDATE_SECRET` (`timingSafeEqual`) for webhook compatibility | Instant cache invalidation on every Admin mutation |

---

## 4. Security, Rate Limit, R2 Bucket Limiter & Rules Parity Matrix

Every rule discovered in `./sinarberkah-plato` and `./sinarberkah-backend` is preserved with zero regression:

| Category | Legacy Rule / Threshold (Source) | Exact Value / Behavior | Next.js + Vercel Serverless Implementation |
|---|---|---|---|
| **Rate Limit: Login** | `RATE_LIMITS.login` (`rate-limits.ts`, `api/auth/login/+server.ts`) | **5 attempts / 15 min (900s)** keyed by `${clientIp}:${email \| 'anonymous'}`; resets counter on success; HTTP `429` + `Retry-After` + Bahasa Indonesia message (`Terlalu banyak percobaan. Coba lagi dalam X menit.`) | **Dual-layer:** Better Auth built-in `rateLimit` (`storage: "database"`, `customRules: { "/sign-in/email": { window: 900, max: 5 } }`) **AND** compound `ip:email` check in `src/actions/auth.ts` backed by Neon `rate_limits` table (`src/lib/rate-limit.ts`) with `resetRateLimit` on successful sign-in |
| **Rate Limit: Upload / Presign** | `RATE_LIMITS.upload` (`rate-limits.ts`, `api/upload/+server.ts`) | **20 requests / 60s** keyed by `actor.id` (admin user ID); HTTP `429` + `Retry-After` | Enforced in `requestUploadPresign` Server Action & `/api/upload/presign` via Neon `rate_limits` (`src/lib/rate-limit.ts`) keyed by authenticated `session.user.id` |
| **Rate Limit: Public API Read** | `RATE_LIMITS.publicRead` (`rate-limits.ts`, `api/products/v1`, `api/gallery/v1`) | **120 requests / 60s** keyed by client IP (`x-real-ip` / first hop `x-forwarded-for`) | Enforced in public Route Handlers via Neon `rate_limits`; returns `429` + `Retry-After` header |
| **Rate Limit: Health Check** | `RATE_LIMITS.health` (`rate-limits.ts`, `api/health`) | **30 requests / 60s** keyed by client IP | Enforced in `/api/health` via Neon `rate_limits` |
| **Rate Limit: Admin Mutations** | Admin CRUD hardening | **60 mutations / 60s** keyed by `session.user.id` | Enforced in all Admin CRUD Server Actions (`create/update/delete` for products, portfolio, patterns) via Neon `rate_limits` |
| **Rate Limit Fail-Open & Cleanup** | `rate-limit.ts`, `cleanup-service.ts` | Atomic SQL `INSERT ... ON CONFLICT DO UPDATE` with window expiry; fail-open with warning log if DB unreachable; expired rows pruned by daily cron | Identical atomic Drizzle SQL query on `rate_limits` + pruned daily in `/api/cron/cleanup-media` |
| **Client IP Extraction** | `getClientIp()` (`rate-limit.ts`) | `x-real-ip` -> first hop of `x-forwarded-for` -> `'unknown'` | Ported verbatim in `src/lib/rate-limit.ts` |
| **R2 Bucket Limiter: Total App Quota** | `R2_APP_QUOTA_MB` (`env.ts`, `uploads/service.ts`) | Default **2560 MB (2.5 GB)** (`R2_APP_QUOTA_MB * 1024 * 1024`), summing `size_bytes + thumb_size_bytes` from Neon `media_objects` (**never** calls R2 `ListObjectsV2`) | Ported in `src/lib/r2-limiter.ts`. Checked before signing Presigned PUT URLs; reserves bytes in `media_objects` atomically to prevent concurrent quota bypass. Rejects with `PAYLOAD_TOO_LARGE` (`413`): *"Kuota penyimpanan media R2 aplikasi penuh. Hapus media lama terlebih dahulu."* |
| **R2 Bucket Limiter: Per-File Size Caps** | `MAX_UPLOAD_MB` (`env.ts`, max `4`), `FULL_MAX_BYTES = 1_048_576` (1 MB) | Raw source max **4 MB** (`MAX_UPLOAD_MB` capped at 4); compressed `full` WebP **<= 1 MB** (1,048,576 bytes); `thumb` WebP **<= 256 KB** | Enforced client-side in `src/lib/image-compress.ts` AND server-side in `src/lib/r2-limiter.ts` before signing. Presigned `PutObjectCommand` strictly binds exact `ContentLength` so browser cannot upload larger payloads |
| **R2 Bucket Limiter: Format, Magic Bytes & Bomb Guard** | `image-pipeline.ts`, `uploads/schemas.ts`, `prepare.ts` | Source allowed: static **JPG, PNG, WebP** only. Rejects GIF, SVG (XSS), AVIF/HEIC, TIFF, animated WebP (`VP8X` bit 1 / `ANIM` / `ANMF`), MIME mismatch, empty file, and decompression bombs (**> 50 MP**). Stored output strictly **`image/webp`** (EXIF stripped, auto-oriented) | Browser validator (`src/lib/image-compress.ts`) inspects magic bytes, animated WebP chunks, and pixel dimensions (`<= 50 MP`), re-encodes via Canvas (`imageOrientation: 'from-image'`) to static WebP (`full` max 1600px quality ladder `0.82 -> 0.72 -> 0.64 -> 0.56 -> 0.48` <= 1 MB + `thumb` max 480px quality `0.78`), stripping EXIF. Presigned `PutObjectCommand` strictly binds `ContentType: 'image/webp'` |
| **R2 Bucket Limiter: Key Naming & Env Isolation** | `media-url.ts`, `media-key.ts`, `env.ts` | Prod (`VERCEL_ENV === 'production'`): `<uuid>.webp` & `<uuid>-thumb.webp`. Non-prod (local/Preview): `dev/<uuid>.webp` & `dev/<uuid>-thumb.webp`. Strict UUID regex validation (`isValidMediaKey`, `isValidObjectKey`). Folder enum: `products \| portfolio \| patterns` | Ported verbatim in `src/lib/media-key.ts` and `src/lib/r2.ts`. Preserves 100% compatibility with existing production R2 objects |
| **R2 Bucket Limiter: Cache-Control** | `IMMUTABLE_CACHE_CONTROL` (`media-url.ts`) | `public, max-age=31536000, immutable` | Bound directly into signed `PutObjectCommand` (`CacheControl`) and passed by browser `PUT` request |
| **R2 Bucket Limiter: Quota Reclamation & Orphan Cleanup** | `media-storage.ts`, `cleanup-service.ts`, `products/service.ts`, `gallery/service.ts` | On entity delete or image replacement: delete BOTH `<key>` and `<thumbKey>` from R2 via `DeleteObjectCommand` + delete `media_objects` row (immediate quota reclaim). Daily cron deletes unreferenced `media_objects` older than **24h grace period** (`MIN_ORPHAN_AGE_MS = 86,400,000 ms`), scanning both `image_url` and inline refs in `description` | Ported verbatim in `src/lib/r2.ts`, `src/lib/r2-limiter.ts`, CRUD actions, and `GET /api/cron/cleanup-media` |
| **R2 Bucket Limiter: Admin Storage UI** | `storage-service.ts`, `MediaStorageDashboard.svelte` | Threshold badges: **Normal** (`< 70%`), **Waspada** (`70–89%`), **Kritis** (`>= 90%`); displays full vs thumb bytes, active vs grace-period vs eligible-cleanup orphans, safe non-secret config, paginated asset list | Rebuilt in `src/app/admin/storage/page.tsx` + summary quota card on `/admin` overview |
| **Auth: Admin-Only & Two-Layer Guard** | Legacy HMAC session + `admin_users.role === 'admin'` | Public sign-up disabled; admin-only access; 7-day `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie | Better Auth (`emailAndPassword: { enabled: true, disableSignUp: true }`, 7-day session, `nextCookies()` last). **Layer 1:** `src/proxy.ts` lightweight session cookie check redirecting unauthenticated `/admin/*` -> `/login`. **Layer 2:** `auth.api.getSession({ headers: await headers() })` + admin check in `src/app/admin/layout.tsx`, every Admin Server Action, and Presign generator |
| **Anti-Spam: Honeypot & Turnstile** | `api/auth/login/+server.ts`, `turnstile.ts`, `LoginForm.svelte` | Hidden `website` field returns silent fake `200` if filled; Cloudflare Turnstile fail-closed siteverify (`action: 'login'`, `TURNSTILE_ALLOWED_HOSTNAMES`, 5s timeout) | Preserved on `/login` (`TurnstileField` React component + `src/lib/turnstile.ts` verified in `src/actions/auth.ts` before invoking Better Auth `signInEmail`) — degrades cleanly if user uses dummy test key in dev |
| **CSRF & CORS** | `assertSameOrigin()` (`request.ts`), `applyCors()` (`with-api.ts`) | Non-safe requests verify `Origin` matches `Host`; public read APIs whitelist `ALLOWED_ORIGINS` with `Vary: Origin`, `Access-Control-Max-Age: 86400`; API responses set `Cache-Control: private, no-store` & `x-request-id` | Next.js Server Actions have built-in Origin/Host CSRF protection; API Route Handlers enforce `assertSameOrigin` + `ALLOWED_ORIGINS` CORS + `Cache-Control: private, no-store` + `x-request-id` |
| **HTTP Security Headers** | Security baseline (upgraded for Next.js + Vercel) | Legacy repos had no explicit global header config; adding full production hardening without breaking Google Maps embed, R2 media, or Turnstile | Configured in `next.config.ts` `headers()`: `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, and tailored `Content-Security-Policy` allowing `'self'`, R2 `NEXT_PUBLIC_R2_PUBLIC_URL` + `*.r2.cloudflarestorage.com` (for direct PUT), `challenges.cloudflare.com` (Turnstile), and `www.google.com/maps` (iframe) |
| **Media URL Allowlist & Normalization** | `media-url.ts` (plato + backend) | Only accepts canonical `<uuid>.webp` / `dev/<uuid>.webp` or HTTPS URLs matching configured `R2_PUBLIC_DOMAIN` (no query/hash, no `//` protocol-relative). Rejects arbitrary external image hosts | Ported in `src/lib/media-url.ts` (client/public rendering) and `src/lib/r2.ts` (`normalizeMediaInputForStorage`) |
| **Validation & Error Masking** | `products/schemas.ts`, `gallery/schemas.ts`, `common.ts`, `errors.ts` | Product: `name` 2–120, `category` 0–60, `description` 0–2000, `price` int `0..1_000_000_000`, `isActive` bool; Gallery: `title` 2–120, `type` 2–60, `description` 0–1000, `image_url` required R2 key/URL; Search `q` max 100 chars; UUID validation before DB queries; technical/DB errors masked with safe Bahasa Indonesia messages | Ported with identical Zod schemas (`src/lib/validations/*`) and error masking helper (`src/lib/errors.ts`) |

---

## 5. Proposed Drizzle PostgreSQL Schema (`src/db/schema/`)

Designed for **Neon HTTP (`drizzle-orm/neon-http`)** with `db.batch([...])` for atomic multi-writes, maintaining **column compatibility** with existing Neon production tables while adding Better Auth tables and explicit `image_key` / `image_size` columns:

### 5.1 `src/db/schema/auth.ts` (Better Auth Tables)
- `user`: `id` (text PK), `name` (text), `email` (text unique), `email_verified` (boolean), `image` (text nullable), `role` (text default `'admin'`), `created_at`, `updated_at`
- `session`: `id` (text PK), `expires_at` (timestamptz), `token` (text unique), `ip_address`, `user_agent`, `user_id` (FK -> `user.id` cascade), `created_at`, `updated_at`
- `account`: `id` (text PK), `account_id`, `provider_id`, `user_id` (FK -> `user.id` cascade), `password` (text), tokens, `created_at`, `updated_at`
- `verification`: `id` (text PK), `identifier`, `value`, `expires_at`, `created_at`, `updated_at`
- `auth_rate_limits` (mapped via Better Auth `rateLimit.modelName: "auth_rate_limits"` so it never collides with existing `rate_limits`): `id` (text PK), `key` (text), `count` (integer), `last_request` (bigint)

### 5.2 `src/db/schema/products.ts` (`products`)
- `id`: `uuid('id').defaultRandom().primaryKey()`
- `name`: `varchar('name', { length: 120 }).notNull()`
- `category`: `varchar('category', { length: 60 }).notNull().default('')`
- `description`: `text('description').notNull().default('')`
- `price`: `integer('price').notNull()` (CHECK `price >= 0`)
- `imageUrl`: `varchar('image_url', { length: 2048 }).notNull().default('')` (stores canonical R2 key or legacy URL for zero-break compatibility)
- `imageKey`: `varchar('image_key', { length: 255 }).notNull().default('')` (canonical R2 object key)
- `imageSize`: `bigint('image_size', { mode: 'number' }).notNull().default(0)` (total bytes `full + thumb`)
- `isActive`: `boolean('is_active').notNull().default(true)`
- `createdAt`: `timestamp('created_at', { withTimezone: true }).defaultNow().notNull()`
- `updatedAt`: `timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()`
- Indexes: `products_created_at_idx (created_at DESC)`, `products_active_idx (is_active, created_at DESC)`

### 5.3 `src/db/schema/gallery.ts` (`gallery_items`)
- `id`: `uuid('id').defaultRandom().primaryKey()`
- `kind`: `varchar('kind', { length: 20 }).notNull()` (`'portfolio' | 'pattern'`)
- `title`: `varchar('title', { length: 120 }).notNull()`
- `type`: `varchar('type', { length: 60 }).notNull()`
- `description`: `varchar('description', { length: 1000 }).notNull().default('')`
- `imageUrl`: `varchar('image_url', { length: 2048 }).notNull()`
- `imageKey`: `varchar('image_key', { length: 255 }).notNull().default('')`
- `imageSize`: `bigint('image_size', { mode: 'number' }).notNull().default(0)`
- `createdAt`: `timestamp('created_at', { withTimezone: true }).defaultNow().notNull()`
- `updatedAt`: `timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()`
- Index: `gallery_items_kind_created_at_idx (kind, created_at DESC)`

### 5.4 `src/db/schema/media.ts` (`media_objects`)
- `key`: `varchar('key', { length: 255 }).primaryKey()` (canonical `<uuid>.webp` or `dev/<uuid>.webp`)
- `folder`: `varchar('folder', { length: 60 }).notNull().default('')` (`products | portfolio | patterns`)
- `sizeBytes`: `bigint('size_bytes', { mode: 'number' }).notNull()` (CHECK `>= 0`)
- `thumbSizeBytes`: `bigint('thumb_size_bytes', { mode: 'number' }).notNull().default(0)` (CHECK `>= 0`)
- `contentType`: `varchar('content_type', { length: 100 }).notNull().default('image/webp')`
- `width`: `integer('width').notNull()` (CHECK `> 0`)
- `height`: `integer('height').notNull()` (CHECK `> 0`)
- `createdAt`: `timestamp('created_at', { withTimezone: true }).defaultNow().notNull()`
- Index: `media_objects_created_at_idx (created_at DESC)`

### 5.5 `src/db/schema/rate-limits.ts` (`rate_limits`)
- `key`: `varchar('key', { length: 255 }).primaryKey()`
- `count`: `integer('count').notNull().default(1)`
- `resetAt`: `timestamp('reset_at', { withTimezone: true }).notNull()`

---

## 6. Dependencies & shadcn/ui Components to Install

### 6.1 Core Runtime Dependencies
- `next` (latest stable 16.x), `react`, `react-dom`
- `drizzle-orm`, `@neondatabase/serverless`
- `better-auth`
- `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`
- `zod`, `react-hook-form`, `@hookform/resolvers`
- `@tanstack/react-table`
- `lucide-react`, `sonner`, `next-themes`, `clsx`, `tailwind-merge`, `class-variance-authority`

### 6.2 Dev Dependencies
- `typescript`, `@types/react`, `@types/react-dom`, `@types/node`
- `tailwindcss`, `@tailwindcss/postcss`, `tw-animate-css`
- `drizzle-kit`
- `eslint`, `eslint-config-next`

### 6.3 shadcn/ui Components (`bunx shadcn@latest add ...`)
`sidebar`, `breadcrumb`, `separator`, `button`, `card`, `input`, `label`, `textarea`, `switch`, `select`, `badge`, `table`, `dialog`, `sheet`, `alert-dialog`, `dropdown-menu`, `avatar`, `skeleton`, `progress`, `tooltip`, `sonner`, `form`

---

## 7. Proposed Folder Structure

```text
sinarberkah-plato/
├── public/
│   ├── favicon.ico
│   └── images/                  # Migrated from static/images/
├── src/
│   ├── proxy.ts                 # Layer 1 admin cookie redirect (Next.js 16 proxy)
│   ├── app/
│   │   ├── globals.css          # Tailwind v4 + Sinar Berkah brand tokens + shadcn tokens
│   │   ├── layout.tsx           # Root html (lang="id"), next/font (Mulish + Open Sans), Toaster
│   │   ├── not-found.tsx
│   │   ├── error.tsx
│   │   ├── robots.ts
│   │   ├── sitemap.ts
│   │   ├── (public)/
│   │   │   ├── layout.tsx       # Skip link, Navbar, <main>, Footer
│   │   │   ├── page.tsx         # Landing page (Hero, About, Services, Banners, Portfolio, Patterns, Materials, Contact)
│   │   │   ├── products/page.tsx
│   │   │   ├── portfolio/page.tsx
│   │   │   ├── gallery/page.tsx
│   │   │   └── article/page.tsx
│   │   ├── login/
│   │   │   └── page.tsx         # Admin login Card + Turnstile + honeypot
│   │   ├── admin/
│   │   │   ├── layout.tsx       # Layer 2 getSession() guard + SidebarProvider + AppSidebar + Breadcrumb
│   │   │   ├── page.tsx         # Dashboard overview + R2 quota summary card
│   │   │   ├── products/page.tsx
│   │   │   ├── portfolio/page.tsx
│   │   │   ├── patterns/page.tsx
│   │   │   └── storage/page.tsx # Full R2 Media Storage & Quota Dashboard
│   │   └── api/
│   │       ├── auth/[...all]/route.ts
│   │       ├── cron/cleanup-media/route.ts
│   │       ├── health/route.ts
│   │       ├── products/v1/route.ts
│   │       ├── products/v1/[id]/route.ts
│   │       ├── gallery/v1/route.ts
│   │       ├── gallery/v1/portfolio/route.ts
│   │       └── revalidate/route.ts
│   ├── actions/
│   │   ├── auth.ts              # Turnstile + honeypot + compound rate-limit login action & logout
│   │   ├── products.ts          # Admin product CRUD + R2 cleanup + revalidatePath/Tag
│   │   ├── gallery.ts           # Admin portfolio & pattern CRUD + R2 cleanup + revalidatePath/Tag
│   │   └── upload.ts            # Presigned PUT URL generator, confirmation, abort, manual orphan cleanup
│   ├── db/
│   │   ├── index.ts             # Neon HTTP + Drizzle instance
│   │   ├── seed.ts              # Idempotent admin seed via Better Auth (ADMIN_EMAIL/PASSWORD/NAME)
│   │   └── schema/
│   │       ├── index.ts
│   │       ├── auth.ts
│   │       ├── products.ts
│   │       ├── gallery.ts
│   │       ├── media.ts
│   │       └── rate-limits.ts
│   ├── lib/
│   │   ├── auth.ts              # Better Auth server config (drizzleAdapter, db rateLimit, nextCookies)
│   │   ├── auth-client.ts       # Better Auth React client
│   │   ├── env.ts               # Validated server env helpers (R2, DB, Turnstile, Quota)
│   │   ├── errors.ts            # AppError + safe Bahasa Indonesia error masking
│   │   ├── rate-limit.ts        # Neon PostgreSQL atomic rate limiter + Vercel IP extraction
│   │   ├── r2.ts                # @aws-sdk/client-s3 client, presigned PUT, head/delete helpers
│   │   ├── r2-limiter.ts        # Quota checks (R2_APP_QUOTA_MB), size/MIME validation, reclaim/summary
│   │   ├── media-key.ts         # Canonical UUID WebP key validation & dev/ prefix logic
│   │   ├── media-url.ts         # Public R2 URL resolution & host allowlist
│   │   ├── image-compress.ts    # Client-side WebP dual compressor (full <=1600px/1MB + thumb <=480px) + magic-byte/bomb checks
│   │   ├── turnstile.ts         # Fail-closed Cloudflare Turnstile verifier
│   │   ├── whatsapp.ts          # WhatsApp deep link builder
│   │   ├── utils.ts             # cn(), formatRupiah(), formatDate(), formatBytes()
│   │   ├── data/
│   │   │   ├── site.ts          # Sinar Berkah profile, address, WhatsApp, nav/footer links
│   │   │   └── content.ts       # Hero slides, services, materials, fallback pattern slides
│   │   └── validations/
│   │       ├── common.ts
│   │       ├── product.ts
│   │       ├── gallery.ts
│   │       └── upload.ts
│   └── components/
│       ├── ui/                  # shadcn/ui primitives
│       ├── public/              # Navbar, Footer, Hero, About, Services, BannerSection, PortfolioPreview, PortfolioRow, PatternCarousel, Materials, Contact, ProductGrid, MediaImage, BrandIcons, JsonLd
│       └── admin/               # AppSidebar, AdminHeader, DataTable, ImageDropzone, ProductManager, GalleryManager, StorageDashboard, ThemeToggle, TurnstileField
├── drizzle.config.ts
├── next.config.ts
├── components.json
├── vercel.json
├── .env.example
└── DEPLOY.md
```

---

## 8. Design Direction & Anti-Slop Quality Commitment (Mode: DURING)

- **Brand Identity Preserved (Figma PLATO v2):**
  - Core Palette: Terracotta Brand `#d94435` (hover `#be3527`), Ink `#222222`, Accessible Muted `#6b6b6b`, Warm Surface `#f7f7f7`, Hairline `#e3e3e3`.
  - **WCAG AA Contrast Upgrade:** Legacy product WhatsApp CTA used white text on `#25D366` (1.98:1 contrast ratio). Upgraded to `#15803d` (hover `#166534`, 5.1:1 contrast with white text) to guarantee WCAG 2.2 AA compliance while preserving recognizable WhatsApp green.
  - Typography: `Mulish` (headings) + `Open Sans` (body) via `next/font/google`.
- **Dials:**
  - Public Landing Page: **ENERGY 2 / RHYTHM 3 / MOTION 2** (distinct section compositions, honest workshop photography, zero fabricated stats/testimonials, `prefers-reduced-motion` respected everywhere).
  - Admin Dashboard: **ENERGY 1 / RHYTHM 1 / MOTION 1** (official shadcn/ui Sidebar layout, light/dark mode toggle verified in both modes, `tabular-nums` for prices and R2 byte metrics, empty/loading/error states on every view).
- **Copywriting:** 100% natural Bahasa Indonesia for all UI labels, validation messages, rate-limit notices, R2 quota errors, and empty states; zero em dashes (`—`).

---

## 9. Confirmation Needed Before Phase 2

Please confirm if you approve `MIGRATION_PLAN.md` so I can proceed to **Phase 2**:
1. Create branch `migrate/nextjs-fullstack` from `main` (and add `.zed/` to `.gitignore`).
2. Preserve all `static/` assets into `public/` and remove legacy SvelteKit/Vite files.
3. Scaffold Next.js 16, Drizzle ORM (Neon), Better Auth, serverless rate limiting, Cloudflare R2 presigned PUT + Bucket Limiter, and shadcn/ui.

*(Optional confirmation: Do you want `/login` to keep the Cloudflare Turnstile widget enabled when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is configured — and gracefully skip only if the env var is omitted in local dev — or enforce it strictly in all environments including local dev with Cloudflare's dummy test key as in the legacy backend?)*
