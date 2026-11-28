import type { Metadata } from "next";

import { ProductManager } from "@/components/admin/product-manager";
import { listAdminProducts } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Produk",
};

export default async function AdminProductsPage() {
  const items = await listAdminProducts();
  return <ProductManager items={items} />;
}
