"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Photo } from "@/lib/types";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";

const photoKey = (photo: Photo, index: number) => (photo.kind === "url" ? `${photo.src}-${index}` : photo.id);

const StageButton = ({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className={cn(
      "inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur transition-[background-color,transform] hover:bg-black/75 active:scale-95",
      className,
    )}
  >
    {children}
  </button>
);

/** Full-screen viewer on a black backdrop. Arrow keys move, Escape closes (native dialog). */
const Lightbox = ({
  photos,
  index,
  onIndex,
  onClose,
  title,
}: {
  photos: Photo[];
  index: number | null;
  onIndex: (index: number) => void;
  onClose: () => void;
  title: string;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const open = index !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const step = (delta: number) => index !== null && onIndex((index + delta + photos.length) % photos.length);

  return (
    <dialog
      ref={ref}
      aria-label={`${title}: fotoğraflar`}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
    >
      {index !== null && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className="min-w-0 truncate text-sm text-white/70">
              <span className="font-semibold text-white">{title}</span>
              <span className="ml-3 tabular-nums">
                {index + 1} / {photos.length}
              </span>
            </p>
            <StageButton label="Kapat" onClick={onClose}>
              <X className="size-5" aria-hidden />
            </StageButton>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
            <PhotoView photo={photos[index]} sizes="size-full" className="bg-transparent" imgClassName="object-contain" />
            {photos.length > 1 && (
              <>
                <StageButton label="Önceki fotoğraf" onClick={() => step(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 sm:left-5">
                  <ChevronLeft className="size-5" aria-hidden />
                </StageButton>
                <StageButton label="Sonraki fotoğraf" onClick={() => step(1)} className="absolute right-3 top-1/2 -translate-y-1/2 sm:right-5">
                  <ChevronRight className="size-5" aria-hidden />
                </StageButton>
              </>
            )}
          </div>
          {photos.length > 1 && (
            <ul className="flex justify-center gap-2 overflow-x-auto px-4 py-4" aria-label="Fotoğraf seç">
              {photos.map((photo, i) => (
                <li key={photoKey(photo, i)} className="w-20 shrink-0">
                  <button
                    type="button"
                    onClick={() => onIndex(i)}
                    aria-label={`Fotoğraf ${i + 1}`}
                    aria-current={i === index}
                    className={cn(
                      "block w-full overflow-hidden rounded-md border-2 transition-opacity",
                      i === index ? "border-white" : "border-transparent opacity-50 hover:opacity-100",
                    )}
                  >
                    <PhotoView photo={photo} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </dialog>
  );
};

/** Main photo stage with arrows, counter, thumbnails and a full-screen viewer. */
export const ListingGallery = ({
  photos,
  title,
  dimmed,
  badges,
}: {
  photos: Photo[];
  title: string;
  dimmed?: boolean;
  badges?: ReactNode;
}) => {
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const count = photos.length;
  const current = Math.min(active, Math.max(0, count - 1));
  const step = (delta: number) => setActive((current + delta + count) % count);

  return (
    <div>
      <div
        className="group/stage relative overflow-hidden rounded-2xl border border-line bg-[#0d0d0e]"
        onKeyDown={(event) => {
          if (count < 2) return;
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
      >
        <button
          type="button"
          onClick={() => count > 0 && setViewer(current)}
          disabled={count === 0}
          aria-label={count > 0 ? `Fotoğrafı büyüt: ${photos[current]?.alt ?? title}` : "Fotoğraf yok"}
          className="block w-full cursor-zoom-in disabled:cursor-default"
        >
          <PhotoView
            photo={photos[current]}
            imgClassName={cn("transition-transform duration-500 ease-out group-hover/stage:scale-[1.02]", dimmed && "grayscale opacity-70")}
          />
        </button>

        {badges && <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">{badges}</div>}

        {count > 0 && (
          <StageButton label="Tam ekran" onClick={() => setViewer(current)} className="absolute right-4 top-4 size-9">
            <Expand className="size-4" aria-hidden />
          </StageButton>
        )}

        {count > 1 && (
          <>
            <StageButton
              label="Önceki fotoğraf"
              onClick={() => step(-1)}
              className="absolute left-4 top-1/2 -translate-y-1/2 opacity-100 sm:opacity-0 sm:group-hover/stage:opacity-100 sm:focus-visible:opacity-100"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </StageButton>
            <StageButton
              label="Sonraki fotoğraf"
              onClick={() => step(1)}
              className="absolute right-4 top-1/2 -translate-y-1/2 opacity-100 sm:opacity-0 sm:group-hover/stage:opacity-100 sm:focus-visible:opacity-100"
            >
              <ChevronRight className="size-5" aria-hidden />
            </StageButton>
            <span className="absolute bottom-4 right-4 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium tabular-nums text-white backdrop-blur">
              {current + 1} / {count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2.5 sm:grid-cols-6" aria-label="Fotoğraflar">
          {photos.map((photo, index) => (
            <li key={photoKey(photo, index)}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Fotoğraf ${index + 1}: ${photo.alt}`}
                aria-pressed={index === current}
                className={cn(
                  "block w-full overflow-hidden rounded-lg border-2 transition-[opacity,border-color]",
                  index === current ? "border-fg" : "border-transparent opacity-60 hover:opacity-100",
                )}
              >
                <PhotoView photo={photo} alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Lightbox photos={photos} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} title={title} />
    </div>
  );
};
