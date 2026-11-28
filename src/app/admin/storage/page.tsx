import type { Metadata } from "next";

import { StorageDashboard } from "@/components/admin/storage-dashboard";
import { getMediaStorageSummary } from "@/lib/r2-limiter";

export const metadata: Metadata = {
  title: "Penyimpanan R2",
};

export default async function AdminStoragePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const data = await getMediaStorageSummary({ page, limit: 10 });

  return <StorageDashboard data={data} />;
}
