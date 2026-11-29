"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      aria-label="Pesan kesalahan"
      className="container-page flex min-h-[70vh] flex-col items-center justify-center py-20 text-center"
    >
      <p className="text-sm font-bold tracking-wider text-brand uppercase">
        Terjadi Kesalahan
      </p>
      <h1 className="mt-2 font-heading text-3xl font-extrabold text-foreground sm:text-4xl">
        Gagal Memuat Halaman
      </h1>
      <p className="mt-3 max-w-md text-base text-muted-foreground">
        Maaf, terjadi kendala saat memproses permintaan Anda. Silakan muat ulang atau kembali ke beranda.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-11 items-center justify-center rounded-xs bg-brand px-6 py-2.5 font-heading text-sm font-bold text-white transition-colors hover:bg-brand-hover"
        >
          Coba Lagi
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-xs border border-border bg-card px-6 py-2.5 font-heading text-sm font-bold text-foreground transition-colors hover:bg-accent"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </section>
  );
}
