import type { Metadata } from "next";

import { GalleryManager } from "@/components/admin/gallery-manager";
import { requireAdminPageSession } from "@/lib/auth";
import { listAdminGallery } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Galeri Pola",
};

export default async function AdminPatternsPage() {
  await requireAdminPageSession();
  const items = await listAdminGallery("pattern");
  return <GalleryManager kind="pattern" items={items} />;
}
