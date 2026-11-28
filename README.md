# Sinar Berkah

Official full-stack website and admin CMS for **Sinar Berkah**, an industrial metal fabrication and laser cutting workshop in Malang, East Java, Indonesia. The workshop produces laser-cut steel plates, acrylic, PVC, and MDF components, architectural ornament panels, entrance gates, stair railings, canopies, and interior partitions.

Visitors can explore services, material specifications, product catalogs, project portfolios, and ornamental pattern collections, then submit custom inquiries directly via WhatsApp. Administrators manage products, portfolio items, pattern galleries, and Cloudflare R2 media storage from the built-in `/admin` dashboard.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack) on Vercel Node.js Serverless (`sin1`)
- **Language**: TypeScript 6.x (`strict: true`)
- **Database & ORM**: Neon PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm/neon-http`) & `drizzle-kit`
- **Authentication**: Better Auth (`drizzleAdapter`, `emailAndPassword` with `disableSignUp: true`, DB-backed rate limit, `nextCookies`) + two-layer route protection (`src/proxy.ts` + server `getAdminSession()`)
- **Media Storage**: Cloudflare R2 (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) with browser-side WebP compression (`full` <= 1600px / 1 MB + `thumb` <= 480px), direct Presigned PUT uploads, and Neon-tracked R2 bucket quota limiting (`2560 MB` default)
- **Styling & UI**: Tailwind CSS v4, shadcn/ui, Lucide icons, `@tanstack/react-table`, `react-hook-form`, Zod 4, Sonner
- **Typography**: `Mulish` (headings) and `Open Sans` (body) via `next/font/google`
- **Package Manager**: Bun (`bun.lock`)

---

## Getting Started

### Prerequisites

Install [Bun](https://bun.sh) (1.4+) and Node.js 22+ (24.x LTS recommended).

### 1. Install Dependencies

```bash
bun install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
# Windows PowerShell / CMD
copy .env.example .env.local

# macOS / Linux
cp .env.example .env.local
```

Key environment variables (see `.env.example` for full documentation):

| Variable | Description | Requirement |
| :-- | :-- | :-- |
| `DATABASE_URL` | Neon PostgreSQL pooled connection string (`?sslmode=require`) | Required |
| `BETTER_AUTH_SECRET` | Random secret (>= 32 chars) for Better Auth session signing | Required |
| `BETTER_AUTH_URL` | Canonical app URL (`http://localhost:3000` in dev) | Required |
| `NEXT_PUBLIC_SITE_URL` | Public site URL for canonical links, `sitemap.xml`, and `robots.txt` | Required |
| `R2_ACCOUNT_ID` / `R2_ENDPOINT` | Cloudflare R2 account ID or S3 endpoint | Required for uploads |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Scoped Cloudflare R2 credentials (`sinar-berkah`) | Required for uploads |
| `NEXT_PUBLIC_R2_PUBLIC_URL`, `R2_PUBLIC_DOMAIN` | Public R2 custom domain (`https://media-sb.raflisahrul.my.id`) | Required for R2 media |
| `R2_APP_QUOTA_MB`, `MAX_UPLOAD_MB` | App R2 storage cap in MB (default `2560`) and per-file max in MB (max `4`) | Optional |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES` | Cloudflare Turnstile protection for `/login` | Required for login |
| `CRON_SECRET` | Bearer secret for daily Vercel Cron (`/api/cron/cleanup-media`) | Recommended (Prod) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Credentials used by the idempotent `db:seed` script | Required for seed |

### 3. Push Schema & Seed Initial Admin

```bash
bun run db:push
bun run db:seed
```

### 4. Run Development Server

```bash
bun run dev
```

- Public site: [http://localhost:3000](http://localhost:3000)
- Admin login: [http://localhost:3000/login](http://localhost:3000/login)

---

## Available Commands

| Command | Action |
| :-- | :-- |
| `bun run dev` | Starts Next.js development server |
| `bun run build` | Builds production Next.js bundle |
| `bun run start` | Runs the production server locally |
| `bun run typecheck` | Runs `tsc --noEmit` |
| `bun run lint` | Runs ESLint (`eslint-config-next`) |
| `bun run db:push` | Pushes Drizzle schema changes to Neon PostgreSQL |
| `bun run db:generate` | Generates Drizzle SQL migration files |
| `bun run db:studio` | Opens Drizzle Studio |
| `bun run db:seed` | Creates or updates the initial admin user idempotently |

---

## Routes & API Endpoints

### Public Pages
- `/` : Landing page (hero slider, about, services, delivery & promo banners, portfolio preview, pattern carousel, materials, Google Maps & WhatsApp contact)
- `/products` : Product catalog with `?q=` search and WhatsApp inquiry CTA (`/cart` and `/produk` redirect permanently with HTTP 308)
- `/portfolio` : Fabrication project portfolio
- `/gallery` : Ornamental pattern gallery
- `/article` : Reserved article listing (`noindex`)
- `/robots.txt` & `/sitemap.xml` : Generated metadata routes

### Admin Panel (`/login` & `/admin`)
- `/login` : Admin sign-in with Cloudflare Turnstile, honeypot, and DB-backed rate limiting (`5 attempts / 15 min`)
- `/admin` : Overview stats (products, portfolio, patterns, R2 bucket quota)
- `/admin/products`, `/admin/portfolio`, `/admin/patterns` : Full CRUD with `@tanstack/react-table` DataTable, Sheet forms, direct R2 WebP upload, and on-demand `revalidatePath`
- `/admin/storage` : Cloudflare R2 quota dashboard (`Normal < 70%`, `Waspada 70-89%`, `Kritis >= 90%`) and orphan asset cleanup

### API Route Handlers
- `GET/POST /api/auth/[...all]` : Better Auth handler
- `GET /api/products/v1`, `GET /api/products/v1/[id]` : Rate-limited public product JSON API (`120 req/min/IP`)
- `GET /api/gallery/v1`, `GET /api/gallery/v1/portfolio` : Rate-limited public gallery JSON API (`120 req/min/IP`)
- `GET /api/health` : Database health check (`30 req/min/IP`)
- `GET /api/cron/cleanup-media` : Daily Vercel Cron (`0 19 * * *`) cleaning orphaned R2 media (>24h) and expired `rate_limits`

---

## Project Structure

```text
public/               # Brand favicon and static photography (/images/**)
src/
  proxy.ts            # Layer 1 admin cookie redirect (Next.js 16 proxy)
  actions/            # Server Actions (auth, products, gallery, R2 presigned upload)
  app/
    (public)/         # Public marketing pages & catalog
    admin/            # Protected admin dashboard & CRUD modules
    login/            # Admin login page
    api/              # Auth, public v1 JSON APIs, health, cron, revalidate
  components/
    ui/               # shadcn/ui primitives
    public/           # Landing page & catalog components
    admin/            # Sidebar, DataTable, ImageDropzone, CRUD managers, StorageDashboard
  db/
    index.ts          # Neon HTTP Drizzle client
    seed.ts           # Idempotent admin seeder
    schema/           # Modular Drizzle schemas (auth, products, gallery, media, rate-limits)
  lib/                # Auth, rate limiter, R2 client & bucket limiter, WebP compressor, Turnstile, validations
```

---

## Deployment

See [DEPLOY.md](./DEPLOY.md) for the complete production checklist covering Neon `db:push` + `db:seed`, Cloudflare R2 CORS policy for browser `PUT` uploads, Vercel Framework Preset (`Next.js`), and post-deploy verification.
