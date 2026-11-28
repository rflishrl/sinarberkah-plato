import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function ButtonLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const isExternal = /^https?:\/\//i.test(href);
  const classes = cn(
    "inline-flex min-h-11 items-center justify-center rounded-xs bg-brand px-6 py-2.5 font-heading text-sm font-bold text-white shadow-xs transition-colors duration-200 hover:bg-brand-hover motion-reduce:transition-none",
    className
  );

  if (isExternal) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
