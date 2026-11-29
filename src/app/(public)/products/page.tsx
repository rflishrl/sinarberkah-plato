import type { Metadata } from "next";

import { EmptyState } from "@/components/public/empty-state";
import { JsonLd } from "@/components/public/json-ld";
import { PageHeader } from "@/components/public/page-header";
import { ProductGrid } from "@/components/public/product-grid";
import { absoluteUrl, buildPublicPageMetadata } from "@/lib/data/site";
import { resolveMediaUrl } from "@/lib/media-url";
import { listPublicProducts } from "@/lib/queries";

export const revalidate = 3600;
const IS_BUILD_PHASE = process.env.NEXT_PHASE === "phase-production-build";

export const metadata: Metadata = buildPublicPageMetadata({
  title: "Produk",
  description: "Daftar produk dan harga dari Sinar Berkah.",
  path: "/products",
});

export default async function ProductsPage() {
  let products: Awaited<ReturnType<typeof listPublicProducts>>["items"] = [];
  try {
    const res = await listPublicProducts({ limit: 100 });
    products = res.items;
  } catch (error) {
    console.error("[products] gagal memuat daftar produk:", error);
    if (!IS_BUILD_PHASE) throw error;
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((product, index) => {
      const safeImage = resolveMediaUrl(product.imageUrl, { variant: "full" });
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Product",
          name: product.name,
          description: product.description || undefined,
          image: safeImage ? absoluteUrl(safeImage) : undefined,
          offers: {
            "@type": "Offer",
            price: product.price,
            priceCurrency: "IDR",
          },
        },
      };
    }),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <PageHeader title="Produk Sinar Berkah" />
      <section className="container-page py-12 lg:py-16">
        {products.length === 0 ? (
          <EmptyState message="Belum ada produk." />
        ) : (
          <ProductGrid products={products} />
        )}
      </section>
    </>
  );
}
