import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Grid3x3,
  HardDrive,
  Images,
  Package,
  Plus,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { requireAdminPageSession } from "@/lib/auth";
import { isR2Configured } from "@/lib/env";
import { formatBytes, formatDate, formatMbOrGb, formatRupiah } from "@/lib/format";
import { getDashboardStats } from "@/lib/queries";
import { getMediaStorageSummary } from "@/lib/r2-limiter";

export default async function AdminDashboardPage() {
  await requireAdminPageSession();
  const storageReady = isR2Configured();
  const [stats, storage] = await Promise.all([
    getDashboardStats(),
    getMediaStorageSummary({ page: 1, limit: 1, includeItems: false }),
  ]);

  const statCards = [
    {
      label: "Katalog Produk",
      value: stats.products,
      sub: `${stats.activeProducts} aktif di situs`,
      href: "/admin/products",
      icon: Package,
    },
    {
      label: "Proyek Portofolio",
      value: stats.portfolio,
      sub: "Tampil di beranda & portofolio",
      href: "/admin/portfolio",
      icon: Images,
    },
    {
      label: "Galeri Pola Cetak",
      value: stats.patterns,
      sub: "Koleksi motif ornamen",
      href: "/admin/patterns",
      icon: Grid3x3,
    },
    {
      label: "Kuota Cloudflare R2",
      value: `${storage.usage.usedPercent}%`,
      sub: `${formatBytes(storage.usage.usedBytes)} / ${formatMbOrGb(storage.usage.quotaMb)}`,
      href: "/admin/storage",
      icon: HardDrive,
    },
  ];

  const quotaBadgeVariant =
    storage.usage.status === "critical"
      ? "destructive"
      : storage.usage.status === "warning"
        ? "secondary"
        : "outline";

  const quotaStatusLabel =
    storage.usage.status === "critical"
      ? "Kritis (>= 90%)"
      : storage.usage.status === "warning"
        ? "Waspada (70-89%)"
        : "Normal (< 70%)";

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan katalog, galeri, dan pemakaian kuota media R2 Sinar Berkah.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="bg-brand text-white hover:bg-brand-hover">
            <Link href="/admin/products">
              <Plus className="mr-1.5 size-4" aria-hidden="true" />
              Kelola Produk
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/storage">
              <HardDrive className="mr-1.5 size-4" aria-hidden="true" />
              Cek Kuota R2
            </Link>
          </Button>
        </div>
      </div>

      {!storageReady ? (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Perhatian Penyimpanan Foto</p>
            <p className="mt-0.5">
              Konfigurasi Cloudflare R2 belum lengkap. Lengkapi variabel{" "}
              <code>R2_*</code> di environment agar unggah foto langsung berfungsi.
            </p>
          </div>
        </div>
      ) : null}

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Ringkasan Statistik
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.href} href={card.href} className="group block">
                <Card className="h-full transition-colors hover:border-brand/50">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {card.label}
                    </CardTitle>
                    <Icon
                      className="size-4 text-muted-foreground group-hover:text-brand-ink"
                      aria-hidden="true"
                    />
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline justify-between">
                      <span className="font-heading text-3xl font-extrabold tabular-nums">
                        {card.value}
                      </span>
                      <ArrowUpRight
                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-ink"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {card.sub}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">Status Kuota Bucket R2</CardTitle>
              <CardDescription>
                Batas aplikasi {formatMbOrGb(storage.usage.quotaMb)} (tercatat di Neon DB).
              </CardDescription>
            </div>
            <Badge variant={quotaBadgeVariant}>{quotaStatusLabel}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress
              value={storage.usage.usedPercent}
              aria-label="Persentase penggunaan kuota bucket Cloudflare R2"
              className="h-2.5"
            />
            <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Terpakai</p>
                <p className="mt-1 font-semibold">
                  {formatBytes(storage.usage.usedBytes)}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Sisa Kuota</p>
                <p className="mt-1 font-semibold">
                  {formatBytes(storage.usage.remainingBytes)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>
                {storage.usage.activeCount} aset aktif • {storage.usage.orphanCount} orphan
              </span>
              <Link
                href="/admin/storage"
                className="font-medium text-brand-ink hover:underline"
              >
                Detail penyimpanan
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">Produk Terbaru Diperbarui</CardTitle>
              <CardDescription>
                5 produk terakhir yang ditambahkan atau diubah.
              </CardDescription>
            </div>
            <Link
              href="/admin/products"
              className="text-xs font-medium text-brand-ink hover:underline"
            >
              Lihat semua
            </Link>
          </CardHeader>
          <CardContent>
            {stats.recentProducts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada produk tercatat.
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {stats.recentProducts.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.category || "Tanpa kategori"} • {formatDate(item.updatedAt)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-semibold text-brand-ink">
                        {formatRupiah(item.price)}
                      </p>
                      <Badge
                        variant={item.isActive ? "outline" : "secondary"}
                        className="mt-0.5 text-xs"
                      >
                        {item.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
