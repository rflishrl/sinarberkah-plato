"use client";

import { useState, type ImgHTMLAttributes } from "react";

import { resolveMediaUrl, type MediaVariant } from "@/lib/media-url";
import { cn } from "@/lib/utils";

interface MediaImageProps
  extends Omit<
    ImgHTMLAttributes<HTMLImageElement>,
    "src" | "loading" | "decoding" | "fetchPriority" | "className"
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
  const initialSrc = resolveMediaUrl(src, {
    thumbUrl: thumbSrc,
    variant,
    fallback,
  });
  const fullSrc = resolveMediaUrl(src, {
    variant: "full",
    fallback,
  });

  const [overrideSrc, setOverrideSrc] = useState<string | null>(null);
  const effectiveSrc = overrideSrc ?? initialSrc;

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
        if (overrideSrc !== null) return;
        if (variant === "thumb" && fullSrc && fullSrc !== effectiveSrc) {
          setOverrideSrc(fullSrc);
        } else if (fallback && fallback !== effectiveSrc) {
          setOverrideSrc(fallback);
        }
      }}
      className={cn(fill && "absolute inset-0 size-full", className)}
      {...rest}
    />
  );
}
