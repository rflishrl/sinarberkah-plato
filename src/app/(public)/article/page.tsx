import type { Metadata } from "next";

import { EmptyState } from "@/components/public/empty-state";
import { PageHeader } from "@/components/public/page-header";

export const metadata: Metadata = {
  title: "Artikel",
  description: "Artikel dan informasi seputar ornamen, plat dan konstruksi.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ArticlePage() {
  return (
    <>
      <PageHeader title="Artikel" />
      <section className="container-page py-12 lg:py-16">
        <EmptyState message="Belum ada artikel." />
      </section>
    </>
  );
}
