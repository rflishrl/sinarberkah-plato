import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container-page flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-bold tracking-wider text-brand uppercase">404</p>
      <h1 className="mt-2 font-heading text-3xl font-extrabold text-foreground sm:text-4xl">
        Halaman Tidak Ditemukan
      </h1>
      <p className="mt-3 max-w-md text-base text-muted-foreground">
        Halaman yang Anda cari mungkin telah dipindahkan atau alamatnya tidak tersedia.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center justify-center rounded-xs bg-brand px-6 py-2.5 font-heading text-sm font-bold text-white transition-colors hover:bg-brand-hover"
      >
        Kembali ke Beranda
      </Link>
    </main>
  );
}
