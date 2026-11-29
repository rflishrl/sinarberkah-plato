"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Clock,
  HardDrive,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { triggerOrphanCleanupAction } from "@/actions/upload";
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
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBytes, formatDate, formatMbOrGb } from "@/lib/format";
import type { MediaStorageSummaryDto } from "@/lib/r2-limiter";

export function StorageDashboard({ data }: { data: MediaStorageSummaryDto }) {
  const router = useRouter();
  const [cleaning, setCleaning] = useState(false);

  const { usage, config, items, pagination } = data;
  const fullShare =
    usage.usedBytes > 0 ? Math.round((usage.fullBytes / usage.usedBytes) * 100) : 0;
  const thumbShare = usage.usedBytes > 0 ? 100 - fullShare : 0;

  const statusMeta =
    usage.status === "critical"
      ? { label: "Kritis (>= 90%)", variant: "destructive" as const, Icon: CircleAlert }
      : usage.status === "warning"
        ? { label: "Waspada (70-89%)", variant: "secondary" as const, Icon: AlertTriangle }
        : { label: "Normal (< 70%)", variant: "outline" as const, Icon: CheckCircle2 };

  const StatusIcon = statusMeta.Icon;

  async function handleCleanup() {
    if (cleaning) return;
    setCleaning(true);
    const res = await triggerOrphanCleanupAction();
    setCleaning(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      `Pembersihan selesai: ${res.data.deleted} media orphan dihapus, ${res.data.purgedRateLimits} entri rate limit dibersihkan.`
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
            Penyimpanan Media R2
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pemantauan kuota bucket Cloudflare R2 tercatat di Neon PostgreSQL (tanpa ListObjectsV2).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.refresh()}
          >
            <RefreshCw className="mr-2 size-4" aria-hidden="true" />
            Segarkan
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={cleaning}
            onClick={() => void handleCleanup()}
          >
            <Trash2 className="mr-2 size-4" aria-hidden="true" />
            {cleaning ? "Membersihkan..." : "Bersihkan Orphan (>24 jam)"}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Ringkasan Kuota Media R2</CardTitle>
            <CardDescription>
              Akumulasi varian full (maks 1600 px) + thumbnail (maks 480 px).
            </CardDescription>
          </div>
          <Badge variant={statusMeta.variant} className="gap-1.5">
            <StatusIcon className="size-3.5" aria-hidden="true" />
            {statusMeta.label}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="font-heading text-3xl font-extrabold tabular-nums">
                {formatBytes(usage.usedBytes)}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                dari kuota aplikasi {formatMbOrGb(usage.quotaMb)}
              </p>
            </div>
            <div className="text-left sm:text-right tabular-nums">
              <p className="text-lg font-bold">{usage.usedPercent}% terpakai</p>
              <p className="text-sm text-muted-foreground">
                Sisa kuota {formatBytes(usage.remainingBytes)} •{" "}
                {usage.totalCount.toLocaleString("id-ID")} aset
              </p>
            </div>
          </div>
          <Progress
            value={usage.usedPercent}
            aria-label="Persentase penggunaan kuota bucket Cloudflare R2"
            className="h-3"
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Komposisi &amp; Status Aset</CardTitle>
            <CardDescription>
              Pemecahan ukuran file WebP serta status referensi konten aktif.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Gambar Full</span>
              <span className="font-semibold tabular-nums">
                {formatBytes(usage.fullBytes)} ({fullShare}%)
              </span>
            </div>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Thumbnail (maks 480 px)</span>
              <span className="font-semibold tabular-nums">
                {formatBytes(usage.thumbBytes)} ({thumbShare}%)
              </span>
            </div>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Aset Aktif (dipakai konten)</span>
              <span className="font-semibold tabular-nums">
                {usage.activeCount.toLocaleString("id-ID")} aset
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Aset Orphan</span>
              <span className="text-right font-semibold tabular-nums">
                {usage.orphanCount.toLocaleString("id-ID")} total
                {usage.orphanCount > 0 ? (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {usage.gracePeriodOrphanCount} tenggang 24 jam •{" "}
                    {usage.eligibleCleanupCount} siap dibersihkan
                  </span>
                ) : null}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Konfigurasi Penyimpanan</CardTitle>
            <CardDescription>
              Metadata non-rahasia lingkungan runtime saat ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Provider Aktif</span>
              <Badge>Cloudflare R2</Badge>
            </div>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Bucket Target</span>
              <span className="font-mono text-xs font-semibold">
                {config.bucketName ?? "Belum diatur"}
              </span>
            </div>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Environment &amp; Prefix Key</span>
              <span className="font-mono text-xs font-semibold">
                {config.environment} ({config.keyPrefix})
              </span>
            </div>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-muted-foreground">Domain Media Publik</span>
              <Badge variant={config.publicDomainConfigured ? "outline" : "secondary"}>
                {config.publicDomainConfigured ? "Terkonfigurasi" : "Belum diatur"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Batas Upload per File</span>
              <span className="font-semibold tabular-nums">{config.maxUploadMb} MB</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-baseline justify-between gap-2">
          <div>
            <CardTitle id="storage-assets-heading" className="text-base">
              Daftar Aset Media R2
            </CardTitle>
            <CardDescription>
              Menampilkan {items.length} dari {pagination.total.toLocaleString("id-ID")} aset.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
              <HardDrive className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-semibold">
                {pagination.total > 0
                  ? "Tidak ada aset di halaman ini"
                  : "Belum ada aset di media_objects"}
              </p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {pagination.total > 0
                  ? "Jumlah halaman berubah setelah pembersihan. Kembali ke halaman pertama untuk melihat daftar aset."
                  : "Unggah foto produk, portofolio, atau galeri pola untuk melihat pencatatan objek WebP di sini."}
              </p>
              {pagination.total > 0 ? (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href="/admin/storage?page=1">Kembali ke halaman 1</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <Table
                responsive
                containerClassName="rounded-md border"
                containerLabelledBy="storage-assets-heading"
              >
                <TableCaption className="sr-only">
                  Daftar aset media WebP di Cloudflare R2 beserta ukuran dan status referensi.
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Aset &amp; Dimensi</TableHead>
                    <TableHead>Folder</TableHead>
                    <TableHead>Ukuran (Full + Thumb)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Tanggal Unggah</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.key}>
                      <TableCell data-label="Aset & Dimensi">
                        <div className="flex items-center gap-3">
                          <div className="relative size-11 shrink-0 overflow-hidden rounded-md border bg-muted">
                            {item.thumbUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.thumbUrl}
                                alt=""
                                width={44}
                                height={44}
                                loading="lazy"
                                className="size-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[260px] break-all font-mono text-xs font-semibold">
                              {item.key}
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {item.width} x {item.height} px
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell data-label="Folder">
                        <Badge variant="outline">{item.folder || "umum"}</Badge>
                      </TableCell>
                      <TableCell data-label="Ukuran (Full + Thumb)" className="tabular-nums">
                        <p className="font-semibold">{formatBytes(item.totalBytes)}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(item.sizeBytes)} + {formatBytes(item.thumbSizeBytes)}
                        </p>
                      </TableCell>
                      <TableCell data-label="Status">
                        {item.isReferenced ? (
                          <Badge variant="outline" className="gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            Aktif
                          </Badge>
                        ) : item.isEligibleForCleanup ? (
                          <Badge variant="secondary" className="gap-1">
                            <AlertTriangle className="size-3.5" aria-hidden="true" />
                            Siap dibersihkan
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="gap-1">
                            <Clock className="size-3.5" aria-hidden="true" />
                            Tenggang 24 jam
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell data-label="Tanggal Unggah" className="text-right text-muted-foreground tabular-nums">
                        {formatDate(item.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          )}

          {pagination.totalPages > 1 ? (
            <nav
              aria-label="Paginasi aset media"
              className="mt-4 flex items-center justify-between text-sm"
            >
              <p className="text-muted-foreground tabular-nums">
                Halaman {pagination.page} dari {pagination.totalPages}
              </p>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={`/admin/storage?page=${Math.max(1, pagination.page - 1)}`}
                    aria-disabled={pagination.page <= 1 ? "true" : undefined}
                    onClick={(event) => {
                      if (pagination.page <= 1) event.preventDefault();
                    }}
                    className={
                      pagination.page <= 1
                        ? "cursor-not-allowed opacity-50"
                        : undefined
                    }
                  >
                    Sebelumnya
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={`/admin/storage?page=${Math.min(pagination.totalPages, pagination.page + 1)}`}
                    aria-disabled={
                      pagination.page >= pagination.totalPages ? "true" : undefined
                    }
                    onClick={(event) => {
                      if (pagination.page >= pagination.totalPages) {
                        event.preventDefault();
                      }
                    }}
                    className={
                      pagination.page >= pagination.totalPages
                        ? "cursor-not-allowed opacity-50"
                        : undefined
                    }
                  >
                    Berikutnya
                  </Link>
                </Button>
              </div>
            </nav>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
