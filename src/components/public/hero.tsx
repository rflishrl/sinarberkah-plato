"use client";

import { useState } from "react";

import { BrandIcon } from "@/components/public/brand-icons";
import { ButtonLink } from "@/components/public/button-link";
import { MediaImage } from "@/components/public/media-image";
import type { HeroSlide } from "@/lib/data/content";
import { cn } from "@/lib/utils";

const arrowBase =
  "inline-flex size-14 items-center justify-center text-white transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-white lg:size-[88px]";
const ghostText =
  "pointer-events-none absolute hidden font-heading text-[clamp(5rem,10vw,8rem)] leading-[1.26] font-extrabold text-ghost select-none lg:block";

export function Hero({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const total = slides.length;
  const slide = slides[index];

  if (!slide) return null;

  const number = String(index + 1).padStart(2, "0");

  function go(step: number) {
    if (total === 0) return;
    const next = (index + step + total) % total;
    setIndex(next);
    const nextSlide = slides[next];
    if (nextSlide) {
      setAnnouncement(`Slide ${next + 1} dari ${total}: ${nextSlide.title}`);
    }
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Sorotan layanan"
      className="relative isolate -mt-16 overflow-x-clip bg-surface pt-16 lg:-mt-[86px] lg:pt-[86px]"
    >
      <div className="relative mx-auto w-full max-w-[1280px] pb-16 lg:h-[634px] lg:pb-0">
        <div
          aria-hidden="true"
          className="absolute top-0 left-[46.17%] -z-10 hidden h-[506px] w-[calc(53.83%+50vw)] bg-white lg:block"
        />

        <span
          aria-hidden="true"
          className={cn(
            ghostText,
            "bottom-[73px] left-[4.375%] -z-10 rotate-180 whitespace-nowrap uppercase [writing-mode:vertical-rl]"
          )}
        >
          Sinar Berkah
        </span>

        <span
          aria-hidden="true"
          className={cn(ghostText, "top-[435px] left-[37.19%] -z-10 tabular-nums")}
        >
          {number}
        </span>

        {slides.map((item, i) => {
          const isCurrent = i === index;
          const HeadingTag = isCurrent ? "h1" : "p";
          return (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} dari ${total}`}
              hidden={!isCurrent}
              className="relative z-10 animate-fade-in px-5 pt-12 sm:px-8 lg:absolute lg:top-[176px] lg:left-[22.11%] lg:w-[34.06%] lg:px-0 lg:pt-0"
            >
              <HeadingTag className="font-heading text-4xl leading-[1.25] font-extrabold text-balance text-ink sm:text-5xl lg:text-[clamp(2.25rem,3.75vw,3rem)]">
                {item.title}
              </HeadingTag>
              <p className="mt-[17px] text-base leading-[22px] font-medium text-pretty text-ink-muted">
                {item.description}
              </p>
              <ButtonLink href={item.ctaHref} className="mt-8 lg:mt-12">
                {item.ctaLabel}
              </ButtonLink>
            </div>
          );
        })}

        <div className="relative mx-5 mt-12 mb-7 sm:mx-8 lg:absolute lg:top-[112px] lg:left-[50.78%] lg:m-0 lg:w-[44.84%]">
          <div className="relative grid aspect-[574/385] w-full overflow-hidden bg-line">
            {slides.map((item, i) => {
              const isCurrent = i === index;
              return (
                <div
                  key={item.id}
                  aria-hidden={!isCurrent}
                  className={cn(
                    "relative col-start-1 row-start-1 size-full transition-opacity duration-300 motion-reduce:transition-none",
                    isCurrent ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
                  )}
                >
                  <MediaImage
                    fill
                    src={item.image.src}
                    variant="full"
                    alt={isCurrent ? item.image.alt : ""}
                    width={1148}
                    height={770}
                    priority={i === 0 ? "high" : "low"}
                    className="object-cover grayscale"
                  />
                </div>
              );
            })}
          </div>

          <div className="absolute right-0 -bottom-7 z-20 flex gap-0.5 lg:top-[calc(100%-24px)] lg:bottom-auto">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Slide sebelumnya"
              className={cn(arrowBase, "bg-ink/80 hover:bg-ink")}
            >
              <BrandIcon name="arrow-back" size={20} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Slide berikutnya"
              className={cn(arrowBase, "bg-ink hover:bg-black")}
            >
              <BrandIcon name="arrow-forward" size={20} />
            </button>
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>
    </section>
  );
}
