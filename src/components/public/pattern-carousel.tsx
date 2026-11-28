"use client";

import { useEffect, useRef, useState } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { MediaImage } from "@/components/public/media-image";
import type { PatternSlide } from "@/lib/data/content";
import { cn } from "@/lib/utils";

const AUTOPLAY_INTERVAL_MS = 4000;

export function PatternCarousel({ slides }: { slides: PatternSlide[] }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const total = slides.length;
  const canAutoplay = isDesktop && !prefersReducedMotion && total > 1;
  const isPlaying = canAutoplay && !interacting;

  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 1024px) and (hover: hover)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setIsDesktop(mqDesktop.matches);
      setPrefersReducedMotion(mqMotion.matches);
    };
    sync();
    mqDesktop.addEventListener("change", sync);
    mqMotion.addEventListener("change", sync);
    return () => {
      mqDesktop.removeEventListener("change", sync);
      mqMotion.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth === 0 || document.hidden) return;
      const current = Math.round(track.scrollLeft / track.clientWidth);
      track.scrollTo({
        left: ((current + 1) % total) * track.clientWidth,
        behavior: "smooth",
      });
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, total]);

  function scrollToSlide(target: number) {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({
      left: target * track.clientWidth,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }

  function handleScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    setIndex(Math.round(track.scrollLeft / track.clientWidth));
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Galeri pola"
      className="mt-10 w-full"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
    >
      <div className="relative mx-auto max-w-[695px]">
        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={() => scrollToSlide((index - 1 + total) % total)}
              aria-label="Slide pola sebelumnya"
              className="absolute top-1/2 -left-14 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand hover:shadow-card lg:flex"
            >
              <BrandIcon name="chevron-left" size={24} />
            </button>
            <button
              type="button"
              onClick={() => scrollToSlide((index + 1) % total)}
              aria-label="Slide pola berikutnya"
              className="absolute top-1/2 -right-14 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand hover:shadow-card lg:flex"
            >
              <BrandIcon name="chevron-right" size={24} />
            </button>
          </>
        ) : null}

        <div
          ref={trackRef}
          onScroll={handleScroll}
          onFocus={() => setInteracting(true)}
          onBlur={() => setInteracting(false)}
          tabIndex={0}
          aria-live={isPlaying ? "off" : "polite"}
          className="flex w-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} dari ${total}`}
              className="w-full shrink-0 snap-center"
            >
              {slide.kind === "strip" ? (
                <MediaImage
                  src={slide.src}
                  variant="full"
                  priority={i === 0 ? undefined : "low"}
                  alt={slide.alt}
                  width={1116}
                  height={446}
                  sizes="(min-width: 768px) 695px, 100vw"
                  className="h-auto w-full"
                />
              ) : (
                <div className="relative mx-auto h-[220px] w-full bg-white sm:h-[360px] lg:h-[440px]">
                  <MediaImage
                    fill
                    src={slide.src}
                    thumbSrc={slide.thumbSrc}
                    variant="thumb"
                    priority={i === 0 ? undefined : "low"}
                    alt={slide.alt}
                    width={480}
                    height={480}
                    sizes="(min-width: 768px) 695px, 100vw"
                    className="object-contain"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="relative mx-auto mt-3 flex w-full max-w-[695px] flex-wrap items-center justify-center">
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            onClick={() => scrollToSlide(i)}
            aria-label={`Tampilkan slide ${i + 1}`}
            aria-current={i === index}
            className="group inline-flex min-h-11 min-w-11 items-center justify-center p-2"
          >
            <span
              className={cn(
                "size-[9px] rounded-full transition-colors duration-200 motion-reduce:transition-none",
                i === index ? "bg-brand" : "bg-line group-hover:bg-ink-muted/50"
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
