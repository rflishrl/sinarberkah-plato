# Panduan Deployment Produksi: Sinar Berkah (Next.js Full-Stack)

Aplikasi ini menyatukan situs publik `sinarberkah-plato` dan panel admin CMS `sinarberkah-backend` ke dalam satu aplikasi **Next.js 16 (App Router)** yang berjalan pada Vercel Node.js Serverless (`sin1`), Neon PostgreSQL, Better Auth, dan Cloudflare R2.

---

## 1. Persiapan Database Neon PostgreSQL

1. Pastikan `DATABASE_URL` di `.env.local` (dan Environment Variables Vercel) mengarah ke database Neon PostgreSQL (gunakan *pooled connection string* dengan `?sslmode=require`).
2. Dorong skema Drizzle ke Neon:
   ```bash
   bun run db:push
   ```
   > Tabel bisnis yang sudah ada (`products`, `gallery_items`, `media_objects`, `rate_limits`) dipertahankan kompatibel; kolom `image_key` dan `image_size` ditambahkan secara aditif, serta tabel Better Auth (`user`, `session`, `account`, `verification`, `auth_rate_limits`) dibuat otomatis.
3. Buat / perbarui akun admin awal secara idempoten (pastikan `ADMIN_EMAIL`, `ADMIN_PASSWORD`, dan `ADMIN_NAME` sudah diisi di `.env.local`):
   ```bash
   bun run db:seed
   ```

---

## 2. Kebijakan CORS Cloudflare R2 (Wajib untuk Direct PUT Upload)

Karena browser mengunggah gambar WebP terkompresi langsung ke Cloudflare R2 menggunakan **Presigned PUT URL** (melewati batas payload 4.5 MB Vercel), buka **Cloudflare Dashboard -> R2 -> Bucket `sinar-berkah` -> Settings -> CORS Policy** dan pasang aturan berikut:

```json
[
  {
    "AllowedOrigins": [
      "https://sinarberkah-plato.vercel.app",
      "https://DOMAIN-PRODUKSI-ANDA.com",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type", "content-length", "cache-control"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

> Pastikan custom domain publik (`https://media-sb.raflisahrul.my.id`) tetap terhubung dengan Cache Rule `public, max-age=31536000, immutable`.

---

## 3. Pengaturan Vercel (Migrasi SvelteKit -> Next.js)

1. Buka **Vercel Project Settings -> Build and Deployment -> Framework Preset** dan ubah dari **SvelteKit** menjadi **Next.js**.
2. Pastikan **Node.js Version** minimal **22.x** (disarankan **24.x**).
3. Install Command: `bun install` | Build Command: `bun run build`.
4. Isi semua Environment Variables di Vercel (Production & Preview) sesuai `.env.example`:
   - **Database:** `DATABASE_URL`
   - **Auth:** `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`
   - **Cloudflare R2:** `R2_ACCOUNT_ID` (atau `R2_ENDPOINT`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `NEXT_PUBLIC_R2_PUBLIC_URL`, `R2_PUBLIC_DOMAIN`, `R2_APP_QUOTA_MB=2560`, `MAX_UPLOAD_MB=4`
   - **Turnstile:** `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES` (tambahkan domain produksi Vercel/custom domain Anda)
   - **Opsional / Cron:** `CRON_SECRET` (diisi agar Vercel Cron harian `0 19 * * *` ke `/api/cron/cleanup-media` aktif), `ALLOWED_ORIGINS`, `REVALIDATE_SECRET`.

---

## 4. Verifikasi Pasca-Deploy

1. **Header Keamanan HTTP:**
   ```bash
   curl -I https://DOMAIN-ANDA/
   ```
   Pastikan header `content-security-policy`, `x-frame-options: SAMEORIGIN`, `x-content-type-options: nosniff`, `referrer-policy`, `permissions-policy`, dan `strict-transport-security` muncul.
2. **Health Check & Rate Limiting:**
   - `GET /api/health` mengembalikan `200 { "success": true, "data": { "status": "ok", "database": "ok" } }` (maks 30 req/menit per IP).
   - Uji 6 percobaan login salah pada `/login` -> percobaan ke-6 ditolak dengan pesan batas percobaan Bahasa Indonesia dan tercatat di Neon `rate_limits` / `auth_rate_limits`.
3. **R2 Bucket Limiter & Direct Upload:**
   - Login ke `/admin`, buka `/admin/storage` untuk memverifikasi kuota terpakai terhadap `R2_APP_QUOTA_MB` (`2560 MB`).
   - Unggah foto di `/admin/products` -> verifikasi browser mengirim `PUT` langsung ke `*.r2.cloudflarestorage.com` (bukan lewat fungsi Next.js), ukuran terkompresi WebP (`full` <= 1 MB + `thumb` <= 480 px), dan metrik kuota di `/admin/storage` bertambah serta berkurang kembali saat item dihapus.
4. **Redirect Permanen & SEO:**
   - `/produk` dan `/cart` mengarah permanen (`308`) ke `/products`.
   - `/robots.txt` dan `/sitemap.xml` mengarah ke domain produksi.
