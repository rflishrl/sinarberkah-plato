import type { Metadata } from "next";

import { EmptyState } from "@/components/public/empty-state";
import { MediaImage } from "@/components/public/media-image";
import { PageHeader } from "@/components/public/page-header";
import { siteConfig } from "@/lib/data/site";
import { listPublicGallery } from "@/lib/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Portofolio",
  description:
    "Proyek ornamen, railing, pagar dan sketsel yang pernah dikerjakan Sinar Berkah.",
  alternates: {
    canonical: `${siteConfig.url}/portfolio`,
  },
};

export default async function PortfolioPage() {
  let items: Awaited<ReturnType<typeof listPublicGallery>>["items"] = [];
  try {
    const res = await listPublicGallery("portfolio", { limit: 100 });
    items = res.items;
  } catch (error) {
    console.error("[portfolio] gagal memuat portofolio:", error);
  }

  return (
    <>
      <PageHeader
        title="Portofolio Sinar Berkah"
        description="Setiap proyek adalah kesempatan untuk menghasilkan ornamen yang unik dan bernilai. Berikut sebagian proyek yang pernah kami kerjakan."
      />
      <section className="container-page py-12 lg:py-16">
        {items.length === 0 ? (
          <EmptyState message="Portofolio belum tersedia." />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col bg-surface p-5">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-line">
                  <MediaImage
                    fill
                    src={item.imageUrl}
                    thumbSrc={item.thumbUrl}
                    variant="thumb"
                    alt={item.title}
                    width={480}
                    height={360}
                    sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <p className="mt-4 text-xs font-bold tracking-wider text-brand uppercase">
                  {item.type}
                </p>
                <h2 className="mt-1 font-heading text-lg font-bold text-ink">
                  {item.title}
                </h2>
                {item.description ? (
                  <p className="mt-2 text-sm text-ink-muted">{item.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
