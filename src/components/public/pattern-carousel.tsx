"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Pause, Play } from "lucide-react";

import { BrandIcon } from "@/components/public/brand-icons";
import { MediaImage } from "@/components/public/media-image";
import type { PatternSlide } from "@/lib/data/content";
import { cn } from "@/lib/utils";

const AUTOPLAY_INTERVAL_MS = 4000;

export function PatternCarousel({ slides }: { slides: PatternSlide[] }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const lastSettledRef = useRef(0);
  const programmaticTargetRef = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const total = slides.length;
  const interacting = hovered || focused;
  const canAutoplay = isDesktop && !prefersReducedMotion && total > 1;
  const isPlaying = canAutoplay && !pausedByUser && !interacting;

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

  const handleSettled = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    programmaticTargetRef.current = null;
    const settled = Math.round(track.scrollLeft / track.clientWidth);
    if (settled !== lastSettledRef.current) {
      lastSettledRef.current = settled;
      setIndex(settled);
      setAnnouncement(`Slide ${settled + 1} dari ${total}`);
    }
  }, [total]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if ("onscrollend" in HTMLElement.prototype) {
      track.addEventListener("scrollend", handleSettled);
      return () => track.removeEventListener("scrollend", handleSettled);
    }
    return undefined;
  }, [handleSettled]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  function scrollToSlide(target: number) {
    const track = trackRef.current;
    if (!track) return;
    programmaticTargetRef.current = target;
    setIndex(target);
    track.scrollTo({
      left: target * track.clientWidth,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }

  function handleTrackKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (total <= 1) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollToSlide((index - 1 + total) % total);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollToSlide((index + 1) % total);
    } else if (event.key === "Home") {
      event.preventDefault();
      scrollToSlide(0);
    } else if (event.key === "End") {
      event.preventDefault();
      scrollToSlide(total - 1);
    }
  }

  function handleScroll() {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (programmaticTargetRef.current !== null) return;
        const track = trackRef.current;
        if (!track || track.clientWidth === 0) return;
        const nearest = Math.round(track.scrollLeft / track.clientWidth);
        setIndex((prev) => (prev === nearest ? prev : nearest));
      });
    }

    if (!("onscrollend" in HTMLElement.prototype)) {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(handleSettled, 150);
    }
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Galeri pola"
      className="mt-10 w-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
        }
      }}
    >
      <div className="relative mx-auto max-w-[695px]">
        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={() => scrollToSlide((index - 1 + total) % total)}
              aria-label="Slide pola sebelumnya"
              className="touch-manipulation absolute top-1/2 -left-14 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand hover:shadow-card lg:flex"
            >
              <BrandIcon name="chevron-left" size={24} />
            </button>
            <button
              type="button"
              onClick={() => scrollToSlide((index + 1) % total)}
              aria-label="Slide pola berikutnya"
              className="touch-manipulation absolute top-1/2 -right-14 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-xs transition-colors hover:text-brand hover:shadow-card lg:flex"
            >
              <BrandIcon name="chevron-right" size={24} />
            </button>
          </>
        ) : null}

        <div
          ref={trackRef}
          onScroll={handleScroll}
          onKeyDown={handleTrackKeyDown}
          tabIndex={0}
          role="group"
          aria-label="Slide galeri pola"
          className="touch-manipulation flex w-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-scrollbar]:hidden"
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
                  className="h-auto w-full"
                />
              ) : (
                <div className="relative mx-auto h-[220px] w-full bg-white sm:h-[360px] lg:h-[440px]">
                  <MediaImage
                    fill
                    src={slide.src}
                    thumbSrc={slide.thumbSrc}
                    variant="full"
                    priority={i === 0 ? undefined : "low"}
                    alt={slide.alt}
                    width={800}
                    height={800}
                    className="object-contain"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <div className="relative mx-auto mt-3 flex w-full max-w-[695px] flex-wrap items-center justify-center gap-1">
        {canAutoplay ? (
          <button
            type="button"
            onClick={() => setPausedByUser((prev) => !prev)}
            aria-pressed={pausedByUser}
            aria-label={pausedByUser ? "Putar otomatis galeri pola" : "Jeda putar otomatis galeri pola"}
            className="inline-flex size-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-brand motion-reduce:transition-none"
          >
            {pausedByUser ? (
              <Play className="size-4" aria-hidden="true" />
            ) : (
              <Pause className="size-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            onClick={() => scrollToSlide(i)}
            aria-label={`Tampilkan slide ${i + 1}`}
            aria-current={i === index ? "true" : undefined}
            className="group inline-flex min-h-11 min-w-11 items-center justify-center p-2"
          >
            <span
              className={cn(
                "h-2.5 rounded-full transition-all duration-200 motion-reduce:transition-none",
                i === index
                  ? "w-6 bg-brand"
                  : "w-2.5 bg-[#767676] group-hover:bg-ink"
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
