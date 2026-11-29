import type { Metadata } from "next";
import { Suspense } from "react";

import { About } from "@/components/public/about";
import { BannerSection } from "@/components/public/banner-section";
import { ButtonLink } from "@/components/public/button-link";
import { Contact } from "@/components/public/contact";
import { Hero } from "@/components/public/hero";
import { JsonLd } from "@/components/public/json-ld";
import { Materials } from "@/components/public/materials";
import { PatternCarousel } from "@/components/public/pattern-carousel";
import { PortfolioPreview } from "@/components/public/portfolio-preview";
import { Services } from "@/components/public/services";
import { Skeleton } from "@/components/ui/skeleton";
import { buildPatternSlides, heroSlides } from "@/lib/data/content";
import { absoluteUrl, siteConfig } from "@/lib/data/site";
import { listPublicGallery } from "@/lib/queries";
import { whatsappLink } from "@/lib/whatsapp";

export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: {
    canonical: siteConfig.url,
  },
};

const IS_BUILD_PHASE = process.env.NEXT_PHASE === "phase-production-build";

async function PortfolioSection() {
  let items: Awaited<ReturnType<typeof listPublicGallery>>["items"] = [];
  try {
    const res = await listPublicGallery("portfolio", { limit: 6 });
    items = res.items;
  } catch (error) {
    console.error("[home] gagal memuat portofolio:", error);
    if (!IS_BUILD_PHASE) throw error;
  }
  return <PortfolioPreview items={items} />;
}

async function PatternsSection() {
  let items: Awaited<ReturnType<typeof listPublicGallery>>["items"] = [];
  try {
    const res = await listPublicGallery("pattern", { limit: 12 });
    items = res.items;
  } catch (error) {
    console.error("[home] gagal memuat galeri pola:", error);
    if (!IS_BUILD_PHASE) throw error;
  }
  const slides = buildPatternSlides(items);

  return (
    <section id="patterns" className="py-16 lg:py-24">
      <div className="container-page flex flex-col items-center text-center">
        <p className="text-sm font-bold text-brand">Galeri Pola</p>
        <h2 className="mt-2 font-heading text-2xl leading-tight font-bold text-balance text-ink">
          Pola Pola Yang Kami Miliki
        </h2>
        <p className="mt-2 max-w-xl font-heading font-medium text-ink-muted">
          kami memiliki banyak pola yang sudah jadi atau bisa juga custom
        </p>
        <ButtonLink href="/gallery" className="mt-6">
          Lihat Semua
        </ButtonLink>
        <PatternCarousel slides={slides} />
      </div>
    </section>
  );
}

function PortfolioSkeleton() {
  return (
    <section className="container-page py-16 lg:py-24">
      <div className="grid gap-6 sm:grid-cols-3">
        <Skeleton className="aspect-[235/250] w-full" />
        <Skeleton className="aspect-[235/250] w-full" />
        <Skeleton className="aspect-[235/250] w-full" />
      </div>
    </section>
  );
}

function PatternsSkeleton() {
  return (
    <section className="container-page py-16 lg:py-24">
      <Skeleton className="mx-auto h-8 w-56" />
      <Skeleton className="mx-auto mt-8 h-[320px] max-w-[695px] w-full" />
    </section>
  );
}

export default function HomePage() {
  const orderHref = whatsappLink(siteConfig.contact.whatsappOrder);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: siteConfig.name,
    description: siteConfig.description,
    url: siteConfig.url,
    telephone: siteConfig.contact.phoneDisplay,
    image: absoluteUrl("/images/hero-1.png"),
    geo: {
      "@type": "GeoCoordinates",
      latitude: siteConfig.location.latitude,
      longitude: siteConfig.location.longitude,
    },
    address: {
      "@type": "PostalAddress",
      streetAddress: siteConfig.location.streetAddress,
      addressLocality: siteConfig.location.locality,
      addressRegion: siteConfig.location.region,
      postalCode: siteConfig.location.postalCode,
      addressCountry: "ID",
    },
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <Hero slides={heroSlides} />
      <About />
      <Services />
      <BannerSection
        eyebrow="Fasilitas kami"
        title="Pengiriman Seluruh Indonesia"
        ctaLabel="Pesan Sekarang"
        ctaHref={orderHref}
        image="/images/delivery-bg.png"
      />
      <Suspense fallback={<PortfolioSkeleton />}>
        <PortfolioSection />
      </Suspense>
      <Suspense fallback={<PatternsSkeleton />}>
        <PatternsSection />
      </Suspense>
      <BannerSection
        tone="dark"
        eyebrow="Promo"
        title="Dapatkan Penawaran Khusus"
        ctaLabel="Pesan Sekarang"
        ctaHref={orderHref}
        image="/images/promo-bg.png"
      />
      <Materials />
      <Contact />
    </>
  );
}
