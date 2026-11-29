import type { Metadata } from "next";

import { GalleryManager } from "@/components/admin/gallery-manager";
import { requireAdminPageSession } from "@/lib/auth";
import { listAdminGallery } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Portofolio",
};

export default async function AdminPortfolioPage() {
  await requireAdminPageSession();
  const items = await listAdminGallery("portfolio");
  return <GalleryManager kind="portfolio" items={items} />;
}
