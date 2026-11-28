"use client";

import { useId, useMemo, useSyncExternalStore } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { EmptyState } from "@/components/public/empty-state";
import { MediaImage } from "@/components/public/media-image";
import { siteConfig } from "@/lib/data/site";
import { formatRupiah } from "@/lib/format";
import type { ProductItem } from "@/lib/queries";
import { whatsappLink } from "@/lib/whatsapp";

function subscribeUrlQuery(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getUrlQuerySnapshot(): string {
  return (new URLSearchParams(window.location.search).get("q") ?? "").slice(0, 100);
}

export function ProductGrid({
  products,
  initialQuery = "",
}: {
  products: ProductItem[];
  initialQuery?: string;
}) {
  const inputId = useId();
  const query = useSyncExternalStore(
    subscribeUrlQuery,
    getUrlQuerySnapshot,
    () => initialQuery.slice(0, 100)
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term)
    );
  }, [products, query]);

  function handleChange(nextValue: string) {
    const clipped = nextValue.slice(0, 100);
    const url = new URL(window.location.href);
    if (clipped.trim()) {
      url.searchParams.set("q", clipped);
    } else {
      url.searchParams.delete("q");
    }
    window.history.replaceState(null, "", url.pathname + url.search);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  return (
    <div>
      <search className="mx-auto mb-10 max-w-sm">
        <label htmlFor={inputId} className="sr-only">
          Cari produk berdasarkan nama atau kategori
        </label>
        <div className="relative">
          <BrandIcon
            name="search"
            size={20}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={inputId}
            name="q"
            type="search"
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            maxLength={100}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Cari produk atau kategori..."
            className="min-h-12 w-full rounded-xs border border-ink-muted/70 bg-white py-2 pr-3 pl-10 text-base text-ink placeholder:text-ink-muted"
          />
        </div>
      </search>

      {visible.length === 0 ? (
        <EmptyState message="Produk tidak ditemukan." />
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {visible.map((product) => (
            <li
              key={product.id}
              className="group flex flex-col justify-between rounded-xs border border-line bg-white p-4 shadow-xs transition-shadow duration-200 hover:shadow-card"
            >
              <div>
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xs bg-line">
                  {product.imageUrl ? (
                    <MediaImage
                      fill
                      src={product.imageUrl}
                      thumbSrc={product.thumbUrl}
                      variant="thumb"
                      alt={product.name}
                      width={480}
                      height={360}
                      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-sm text-ink-muted">
                      Tanpa foto
                    </div>
                  )}
                </div>
                {product.category ? (
                  <p className="mt-3 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                    {product.category}
                  </p>
                ) : null}
                <h2 className="mt-1 font-heading text-lg font-bold text-ink">
                  {product.name}
                </h2>
                <p className="mt-1 text-base font-bold text-brand tabular-nums">
                  {formatRupiah(product.price)}
                </p>
                {product.description ? (
                  <p className="mt-1 line-clamp-2 text-sm text-ink-muted">
                    {product.description}
                  </p>
                ) : null}
              </div>
              <div className="mt-4 pt-2">
                <a
                  href={whatsappLink(
                    siteConfig.contact.whatsappOrder,
                    `Halo, saya tertarik dengan produk ${product.name}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xs bg-[#15803d] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-200 hover:bg-[#166534] motion-reduce:transition-none"
                >
                  <BrandIcon name="whatsapp" size={18} />
                  <span>Tanya via WhatsApp</span>
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
