import type { Metadata } from "next";

import { GalleryManager } from "@/components/admin/gallery-manager";
import { listAdminGallery } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Portofolio",
};

export default async function AdminPortfolioPage() {
  const items = await listAdminGallery("portfolio");
  return <GalleryManager kind="portfolio" items={items} />;
}
