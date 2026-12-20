"use client";

import { ImageOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { imageHasTransparency } from "@/lib/photo-alpha";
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
  // A cut-out (transparent) photo drops the stage behind it and is shown whole, on whatever is behind the photo.
  const [clear, setClear] = useState<{ src: string; transparent: boolean } | null>(null);
  const transparent = clear?.src === src && clear.transparent;
  return (
    <div
      data-photo-transparent={transparent || undefined}
      className={cn("relative overflow-hidden bg-raised", sizes, className, transparent && "bg-transparent!")}
    >
      {status === "loading" && <div aria-hidden className="absolute inset-0 animate-pulse bg-raised" />}
      {status === "missing" && fallback}
      {status === "missing" && !fallback && (
        // Container query: on small thumbnails only the icon shows; the words would be cut off.
        <div className="@container absolute inset-0 flex flex-col items-center justify-center gap-2 text-subtle">
          <ImageOff className="size-4 @min-[6.5rem]:size-6" strokeWidth={1.5} aria-hidden />
          <span className="sr-only text-xs @min-[6.5rem]:not-sr-only">Fotoğraf yok</span>
        </div>
      )}
      {src && (
        <img
          src={src}
          alt={alt ?? photo?.alt ?? ""}
          loading="lazy"
          decoding="async"
          onLoad={(event) => setClear({ src, transparent: imageHasTransparency(event.currentTarget) })}
          className={cn("absolute inset-0 size-full object-cover", imgClassName, transparent && "object-contain p-[6%]")}
        />
      )}
    </div>
  );
};
