"use client";

import { useState, type ImgHTMLAttributes } from "react";

import { useMediaDomain } from "@/components/providers";
import { resolveMediaUrl, type MediaVariant } from "@/lib/media-url";
import { cn } from "@/lib/utils";

interface MediaImageProps
  extends Omit<
    ImgHTMLAttributes<HTMLImageElement>,
    "src" | "loading" | "decoding" | "fetchPriority" | "className" | "sizes"
  > {
  src: string | null | undefined;
  thumbSrc?: string | null | undefined;
  variant?: MediaVariant;
  priority?: "high" | "low";
  fill?: boolean;
  fallback?: string;
  alt: string;
  className?: string;
}

export function MediaImage({
  src,
  thumbSrc,
  variant = "full",
  priority,
  fill = false,
  fallback,
  alt,
  className,
  ...rest
}: MediaImageProps) {
  const mediaDomain = useMediaDomain();
  const initialSrc = resolveMediaUrl(src, {
    thumbUrl: thumbSrc,
    variant,
    fallback,
    mediaDomain,
  });
  const fullSrc = resolveMediaUrl(src, {
    variant: "full",
    fallback,
    mediaDomain,
  });

  const sourceKey = `${initialSrc}|${fullSrc}|${fallback ?? ""}`;
  const [errorState, setErrorState] = useState<{
    key: string;
    overrideSrc: string | null;
    step: 0 | 1 | 2;
  }>({ key: sourceKey, overrideSrc: null, step: 0 });

  const currentStep = errorState.key === sourceKey ? errorState.step : 0;
  const effectiveSrc =
    errorState.key === sourceKey && errorState.overrideSrc !== null
      ? errorState.overrideSrc
      : initialSrc;

  if (!effectiveSrc) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={effectiveSrc}
      alt={alt}
      loading={priority === "high" ? undefined : "lazy"}
      decoding="async"
      fetchPriority={priority}
      onError={() => {
        if (currentStep === 0 && variant === "thumb" && fullSrc && fullSrc !== effectiveSrc) {
          setErrorState({ key: sourceKey, overrideSrc: fullSrc, step: 1 });
          return;
        }
        if (currentStep < 2 && fallback && fallback !== effectiveSrc) {
          setErrorState({ key: sourceKey, overrideSrc: fallback, step: 2 });
        }
      }}
      className={cn(fill && "absolute inset-0 size-full", className)}
      {...rest}
    />
  );
}
