"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

import { ThemeToggle } from "@/components/admin/theme-toggle";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

const LABELS: Record<string, string> = {
  products: "Produk",
  portfolio: "Portofolio",
  patterns: "Galeri Pola",
  storage: "Penyimpanan R2",
};

export function AdminHeader() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean).slice(1);

  const crumbs =
    segments.length === 0
      ? [{ label: "Dashboard", href: "/admin", isCurrent: true }]
      : [
          { label: "Dashboard", href: "/admin", isCurrent: false },
          ...segments.map((seg, idx) => ({
            label: LABELS[seg] ?? seg,
            href: `/admin/${segments.slice(0, idx + 1).join("/")}`,
            isCurrent: idx === segments.length - 1,
          })),
        ];

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-background/90 px-4 backdrop-blur-md">
      <div className="flex items-center gap-2">
        <SidebarTrigger className="-ml-2 size-11" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.href}>
                {index > 0 ? <BreadcrumbSeparator className="hidden sm:block" /> : null}
                <BreadcrumbItem className={index === 0 && crumbs.length > 1 ? "hidden sm:block" : undefined}>
                  {crumb.isCurrent ? (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <Link href={crumb.href}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <ThemeToggle />
    </header>
  );
}
