"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Photo } from "@/lib/types";
import { PhotoView } from "../photo";
import { IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";

/** Thumbnail grid; each photo opens in a larger viewer with previous/next controls. */
export const PhotoGallery = ({ photos, title }: { photos: Photo[]; title: string }) => {
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return <p className="text-sm text-muted">Fotoğraf eklenmemiş.</p>;
  const current = open === null ? undefined : photos[open];
  const step = (delta: number) => setOpen((index) => (index === null ? null : (index + delta + photos.length) % photos.length));

  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.kind === "stored" ? photo.id : `${photo.src}-${index}`}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={`${index + 1}. fotoğrafı büyüt`}
              className="block w-full overflow-hidden rounded-lg border border-line transition-opacity hover:opacity-90"
            >
              <PhotoView photo={photo} alt="" />
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title={`${title} · ${open === null ? "" : `${open + 1} / ${photos.length}`}`}
        size="lg"
      >
        <div
          className="flex flex-col gap-4"
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") step(1);
            if (event.key === "ArrowLeft") step(-1);
          }}
        >
          <PhotoView photo={current} className="rounded-lg" imgClassName="object-contain" />
          {photos.length > 1 && (
            <div className="flex justify-between">
              <IconButton label="Önceki fotoğraf" onClick={() => step(-1)} className="border border-line">
                <ChevronLeft className="size-5" aria-hidden />
              </IconButton>
              <IconButton label="Sonraki fotoğraf" onClick={() => step(1)} className="border border-line">
                <ChevronRight className="size-5" aria-hidden />
              </IconButton>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
};
