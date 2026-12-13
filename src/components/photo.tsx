"use client";

import { ImageOff } from "lucide-react";
import type { ReactNode } from "react";
import { usePhotoSrc } from "@/lib/photos";
import type { Photo } from "@/lib/types";
import { cn } from "./ui/cn";

/* eslint-disable @next/next/no-img-element -- photos come from IndexedDB blobs or static SVGs */

/** Renders a stored or static photo with loading and missing states, at a fixed aspect ratio. */
export const PhotoView = ({
  photo,
  className,
  imgClassName,
  sizes = "aspect-[4/3]",
  alt,
  fallback,
}: {
  photo: Photo | undefined;
  className?: string;
  imgClassName?: string;
  sizes?: string;
  alt?: string;
  /** Shown instead of "Fotoğraf yok" when there is no photo. */
  fallback?: ReactNode;
}) => {
  const { src, status } = usePhotoSrc(photo);
  return (
    <div className={cn("relative overflow-hidden bg-raised", sizes, className)}>
      {status === "loading" && <div aria-hidden className="absolute inset-0 animate-pulse bg-raised" />}
      {status === "missing" && fallback}
      {status === "missing" && !fallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-subtle">
          <ImageOff className="size-6" strokeWidth={1.5} aria-hidden />
          <span className="text-xs">Fotoğraf yok</span>
        </div>
      )}
      {src && (
        <img
          src={src}
          alt={alt ?? photo?.alt ?? ""}
          loading="lazy"
          decoding="async"
          className={cn("absolute inset-0 size-full object-cover", imgClassName)}
        />
      )}
    </div>
  );
};
