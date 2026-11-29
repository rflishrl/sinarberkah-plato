"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { ButtonLink } from "@/components/public/button-link";
import { navLinks, siteConfig } from "@/lib/data/site";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

export function Navbar() {
  const pathname = usePathname();
  const menuId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isTransparent = pathname === "/" && !scrolled && !isOpen;
  const contactHref = whatsappLink(siteConfig.contact.whatsappGeneral);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 64rem)");
    const onBreakpoint = () => {
      if (mq.matches) {
        const panel = panelRef.current;
        if (panel && typeof panel.hidePopover === "function" && panel.matches(":popover-open")) {
          panel.hidePopover();
        }
        setIsOpen(false);
      }
    };
    mq.addEventListener("change", onBreakpoint);
    return () => mq.removeEventListener("change", onBreakpoint);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      setIsOpen(toggleEvent.newState === "open");
    };
    panel.addEventListener("toggle", onToggle);
    return () => panel.removeEventListener("toggle", onToggle);
  }, []);

  function closeMenu() {
    const panel = panelRef.current;
    if (!panel) return;
    if (typeof panel.hidePopover === "function" && panel.matches(":popover-open")) {
      panel.hidePopover();
    } else {
      setIsOpen(false);
    }
  }

  function handleFallbackToggle() {
    if (typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype) {
      return;
    }
    setIsOpen((prev) => !prev);
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-colors duration-200 motion-reduce:transition-none",
        isTransparent
          ? "border-transparent bg-transparent"
          : "border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85"
      )}
    >
      <div className="container-page flex min-h-16 items-center gap-6 py-2 lg:min-h-[86px] lg:gap-0">
        <Link
          href="/"
          className="shrink-0 font-sans text-xl font-extrabold text-ink uppercase sm:text-2xl"
        >
          {siteConfig.name}
        </Link>

        <nav aria-label="Navigasi utama" className="flex flex-1 items-center lg:ml-[52px]">
          <button
            ref={triggerRef}
            type="button"
            popoverTarget={menuId}
            popoverTargetAction="toggle"
            aria-label={isOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={isOpen}
            aria-controls={menuId}
            onClick={handleFallbackToggle}
            className="site-nav-trigger -mr-2 ml-auto inline-flex size-11 items-center justify-center rounded-xs text-ink lg:hidden"
          >
            <BrandIcon name={isOpen ? "close" : "menu"} size={26} />
          </button>

          <div
            ref={panelRef}
            id={menuId}
            popover="auto"
            data-open={isOpen ? "true" : undefined}
            className="site-nav-panel"
          >
            <div className="container-page flex w-full flex-col py-3 lg:flex-row lg:items-center lg:p-0">
              <ul className="flex flex-col lg:flex-row lg:items-center lg:gap-8">
                {navLinks.map((link) => {
                  const active = pathname === link.href;
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        aria-current={active ? "page" : undefined}
                        onClick={closeMenu}
                        className={cn(
                          "flex min-h-12 items-center text-base font-medium transition-colors duration-200 motion-reduce:transition-none lg:min-h-11",
                          active
                            ? "font-semibold text-brand underline decoration-2 underline-offset-4"
                            : "text-ink-muted hover:text-brand"
                        )}
                      >
                        {link.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 lg:mt-0 lg:ml-auto" onClick={closeMenu}>
                <ButtonLink href={contactHref} className="w-full lg:w-auto">
                  Hubungi Kami
                </ButtonLink>
              </div>
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}
