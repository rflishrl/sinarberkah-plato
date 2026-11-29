"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { MediaImage } from "@/components/public/media-image";
import type { GalleryItem } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function PortfolioRow({ items }: { items: GalleryItem[] }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canScroll, setCanScroll] = useState(true);
  const [announcement, setAnnouncement] = useState("");

  const totalMarqueeCopies = useMemo(() => {
    const minPerHalf = Math.max(1, Math.ceil(4 / Math.max(items.length, 1)));
    return minPerHalf * 2;
  }, [items.length]);

  const marqueeItems = useMemo(
    () =>
      items.length === 0
        ? []
        : Array.from({ length: totalMarqueeCopies }, (_, copy) =>
            items.map((item) => ({
              item,
              isClone: copy > 0,
              key: copy === 0 ? item.id : `${item.id}-clone-${copy}`,
            }))
          ).flat(),
    [items, totalMarqueeCopies]
  );

  const syncActiveCard = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    setCanScroll(viewport.scrollWidth > viewport.clientWidth + 2);

    const cards = Array.from(
      viewport.querySelectorAll<HTMLElement>("figure:not([data-clone])")
    );
    if (cards.length === 0) return;

    const atEnd = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2;
    if (atEnd) {
      setActiveIndex(cards.length - 1);
      return;
    }

    const viewportLeft = viewport.getBoundingClientRect().left;
    const inset = parseFloat(getComputedStyle(viewport).scrollPaddingLeft) || 0;
    let closest = 0;
    let smallestGap = Infinity;
    cards.forEach((card, i) => {
      const gap = Math.abs(card.getBoundingClientRect().left - viewportLeft - inset);
      if (gap < smallestGap) {
        smallestGap = gap;
        closest = i;
      }
    });
    setActiveIndex(closest);
  }, []);

  const handleScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      syncActiveCard();
    });
  }, [syncActiveCard]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(syncActiveCard);
    observer.observe(viewport);
    return () => {
      observer.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [syncActiveCard]);

  function scrollToCard(index: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const cards = Array.from(
      viewport.querySelectorAll<HTMLElement>("figure:not([data-clone])")
    );
    const card = cards[index];
    if (!card) return;

    const inset = parseFloat(getComputedStyle(viewport).scrollPaddingLeft) || 0;
    const delta =
      card.getBoundingClientRect().left - viewport.getBoundingClientRect().left - inset;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollBy({
      left: delta,
      behavior: reduceMotion ? "auto" : "smooth",
    });
    const targetItem = items[index];
    if (targetItem) {
      setAnnouncement(`Proyek ${index + 1} dari ${items.length}: ${targetItem.title}`);
    }
  }

  const marqueeStyle = {
    "--marquee-duration": `${Math.max(items.length, 1) * 12}s`,
  } as CSSProperties;

  return (
    <div className="min-w-0">
      <div
        ref={viewportRef}
        tabIndex={0}
        onScroll={handleScroll}
        role="region"
        aria-label="Contoh proyek yang pernah dikerjakan"
        className="marquee-viewport snap-x snap-mandatory scroll-pl-5 [scrollbar-width:none] overflow-x-auto overscroll-x-contain px-5 pb-4 focus-visible:outline-2 focus-visible:outline-brand sm:scroll-pl-8 sm:px-8 lg:pr-0 lg:pl-6 [&::-webkit-scrollbar]:hidden"
      >
        <div className="marquee-track flex w-max" style={marqueeStyle}>
          {marqueeItems.map((entry) => (
            <figure
              key={entry.key}
              data-clone={entry.isClone ? "" : undefined}
              aria-hidden={entry.isClone ? true : undefined}
              className="relative mr-4 aspect-[235/250] w-[70vw] max-w-60 shrink-0 snap-start bg-line sm:w-60"
            >
              <MediaImage
                fill
                src={entry.item.imageUrl}
                thumbSrc={entry.item.thumbUrl}
                variant="thumb"
                alt={entry.isClone ? "" : entry.item.title}
                width={480}
                height={510}
                className="object-cover"
              />
            </figure>
          ))}
        </div>
      </div>

      {items.length > 1 && canScroll ? (
        <div className="marquee-dots mt-3 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => scrollToCard(Math.max(activeIndex - 1, 0))}
            disabled={activeIndex === 0}
            aria-label="Proyek sebelumnya"
            className="hidden size-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand disabled:opacity-40 lg:inline-flex"
          >
            <BrandIcon name="chevron-left" size={20} />
          </button>

          <div className="flex flex-wrap items-center justify-center">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToCard(i)}
                aria-label={`Tampilkan proyek ${i + 1}`}
                aria-current={i === activeIndex ? "true" : undefined}
                className="group inline-flex min-h-11 min-w-11 items-center justify-center p-2"
              >
                <span
                  className={cn(
                    "h-2.5 rounded-full transition-all duration-200 motion-reduce:transition-none",
                    i === activeIndex
                      ? "w-6 bg-brand"
                      : "w-2.5 bg-[#767676] group-hover:bg-ink"
                  )}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollToCard(Math.min(activeIndex + 1, items.length - 1))}
            disabled={activeIndex === items.length - 1}
            aria-label="Proyek berikutnya"
            className="hidden size-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand disabled:opacity-40 lg:inline-flex"
          >
            <BrandIcon name="chevron-right" size={20} />
          </button>
        </div>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
