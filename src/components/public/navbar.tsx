"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { ButtonLink } from "@/components/public/button-link";
import { navLinks, siteConfig } from "@/lib/data/site";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

export function Navbar() {
  const pathname = usePathname();
  const menuId = useId();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const isOpen = openPath === pathname;
  const isTransparent = pathname === "/" && !scrolled && !isOpen;
  const contactHref = whatsappLink(siteConfig.contact.whatsappGeneral);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPath(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-colors duration-200 motion-reduce:transition-none",
        isTransparent
          ? "border-transparent bg-transparent"
          : "border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85"
      )}
    >
      <div className="container-page flex h-16 items-center gap-6 lg:h-[86px] lg:gap-0">
        <Link
          href="/"
          className="font-sans text-xl font-extrabold text-ink uppercase sm:text-2xl"
        >
          {siteConfig.name}
        </Link>

        <nav aria-label="Navigasi utama" className="hidden lg:ml-[52px] lg:block">
          <ul className="flex items-center gap-8">
            {navLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "text-base font-medium transition-colors duration-200 motion-reduce:transition-none",
                      active ? "text-brand" : "text-ink-muted hover:text-brand"
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto hidden lg:block">
          <ButtonLink href={contactHref}>Hubungi kami</ButtonLink>
        </div>

        <button
          type="button"
          className="-mr-2 ml-auto inline-flex size-11 items-center justify-center rounded-xs text-ink lg:hidden"
          aria-label={isOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={isOpen}
          aria-controls={menuId}
          onClick={() => setOpenPath(isOpen ? null : pathname)}
        >
          <BrandIcon name={isOpen ? "close" : "menu"} size={26} />
        </button>
      </div>

      <div
        id={menuId}
        hidden={!isOpen}
        className="border-t border-line bg-surface lg:hidden"
      >
        <nav aria-label="Navigasi seluler" className="container-page py-3">
          <ul className="flex flex-col">
            {navLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenPath(null)}
                    className={cn(
                      "flex min-h-12 items-center text-base font-medium transition-colors duration-200 motion-reduce:transition-none",
                      active ? "text-brand" : "text-ink-muted hover:text-brand"
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <ButtonLink href={contactHref} className="mt-3 w-full">
            Hubungi Kami
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
