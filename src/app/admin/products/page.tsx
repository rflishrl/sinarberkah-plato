import type { Metadata } from "next";

import { ProductManager } from "@/components/admin/product-manager";
import { requireAdminPageSession } from "@/lib/auth";
import { listAdminProducts } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Produk",
};

export default async function AdminProductsPage() {
  await requireAdminPageSession();
  const items = await listAdminProducts();
  return <ProductManager items={items} />;
}
