import type { Metadata } from "next";

import { StorageDashboard } from "@/components/admin/storage-dashboard";
import { requireAdminPageSession } from "@/lib/auth";
import { getMediaStorageSummary } from "@/lib/r2-limiter";

export const metadata: Metadata = {
  title: "Penyimpanan R2",
};

export default async function AdminStoragePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireAdminPageSession();
  const params = await searchParams;
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const page =
    Number.isFinite(parsedPage) && parsedPage >= 1 && parsedPage <= 10_000
      ? parsedPage
      : 1;
  const data = await getMediaStorageSummary({ page, limit: 10 });

  return <StorageDashboard data={data} />;
}
