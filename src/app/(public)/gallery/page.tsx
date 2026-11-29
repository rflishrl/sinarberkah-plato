import type { Metadata } from "next";

import { EmptyState } from "@/components/public/empty-state";
import { MediaImage } from "@/components/public/media-image";
import { PageHeader } from "@/components/public/page-header";
import { buildPublicPageMetadata } from "@/lib/data/site";
import { listPublicGallery } from "@/lib/queries";

export const revalidate = 3600;
const IS_BUILD_PHASE = process.env.NEXT_PHASE === "phase-production-build";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Galeri Pola",
  description:
    "Koleksi pola ornamen Sinar Berkah. Tersedia pola jadi maupun pola custom sesuai kebutuhan Anda.",
  path: "/gallery",
  image: {
    path: "/images/pattern-gallery.png",
    width: 1116,
    height: 446,
    alt: "Lima contoh pola ornamen Sinar Berkah",
  },
});

export default async function GalleryPage() {
  let items: Awaited<ReturnType<typeof listPublicGallery>>["items"] = [];
  try {
    const res = await listPublicGallery("pattern", { limit: 100 });
    items = res.items;
  } catch (error) {
    console.error("[gallery] gagal memuat galeri pola:", error);
    if (!IS_BUILD_PHASE) throw error;
  }

  return (
    <>
      <PageHeader
        title="Galeri Pola Sinar Berkah"
        description="Pilih pola yang sudah jadi atau kirimkan pola Anda sendiri. Kami akan membuatnya sesuai kebutuhan."
      />
      <section className="container-page py-12 lg:py-16">
        {items.length === 0 ? (
          <EmptyState message="Galeri pola belum tersedia." />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id}>
                <figure>
                  <div className="relative aspect-[3/4] w-full overflow-hidden border border-line bg-white">
                    <MediaImage
                      fill
                      src={item.imageUrl}
                      thumbSrc={item.thumbUrl}
                      variant="thumb"
                      alt={item.title}
                      width={480}
                      height={640}
                      className="object-contain"
                    />
                  </div>
                  <figcaption className="mt-3">
                    <p className="text-xs font-bold tracking-wider text-brand uppercase">
                      {item.type}
                    </p>
                    <h2 className="font-heading text-lg font-bold text-ink">
                      {item.title}
                    </h2>
                    {item.description ? (
                      <p className="mt-1 text-sm text-ink-muted">{item.description}</p>
                    ) : null}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
