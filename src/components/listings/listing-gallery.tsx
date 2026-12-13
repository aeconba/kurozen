"use client";

import { ChevronLeft, ChevronRight, Expand, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import type { ListingCategory, Photo } from "@/lib/types";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";
import { CategoryPlaceholder } from "./category-tiles";

/**
 * Horizontal swipe on touch screens: calls onSwipe(-1 | 1) for a clear sideways flick and tells the caller to
 * ignore the click that follows it. Vertical movement is left to the page (touch-action: pan-y on the element).
 */
const useSwipe = (onSwipe: (direction: 1 | -1) => void) => {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  return {
    swiped,
    handlers: {
      onPointerDown: (event: ReactPointerEvent) => {
        if (event.pointerType === "mouse") return;
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        swiped.current = false;
      },
      onPointerUp: (event: ReactPointerEvent) => {
        const from = start.current;
        start.current = null;
        if (!from || from.id !== event.pointerId) return;
        const dx = event.clientX - from.x;
        const dy = event.clientY - from.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          onSwipe(dx < 0 ? 1 : -1);
        }
      },
      onPointerCancel: () => {
        start.current = null;
      },
    },
  };
};

const MAX_ZOOM = 4;

/**
 * The page itself cannot be pinch-zoomed on phones, so the full-screen viewer zooms its photo: pinch with two
 * fingers, double-tap or the zoom button; drag to look around while zoomed. Swipes change photos at 1×.
 */
const ZoomStage = ({ photo, onSwipe }: { photo: Photo | undefined; onSwipe: (direction: 1 | -1) => void }) => {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const gesture = useRef<{ distance: number; scale: number; x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const clamp = (next: { scale: number; x: number; y: number }) => {
    const box = boxRef.current?.getBoundingClientRect();
    const scale = Math.min(MAX_ZOOM, Math.max(1, next.scale));
    if (!box || scale === 1) return { scale, x: 0, y: 0 };
    const limitX = (box.width * (scale - 1)) / 2;
    const limitY = (box.height * (scale - 1)) / 2;
    return { scale, x: Math.min(limitX, Math.max(-limitX, next.x)), y: Math.min(limitY, Math.max(-limitY, next.y)) };
  };

  const toggleZoom = (clientX?: number, clientY?: number) => {
    setView((current) => {
      if (current.scale > 1) return { scale: 1, x: 0, y: 0 };
      const box = boxRef.current?.getBoundingClientRect();
      if (!box || clientX === undefined || clientY === undefined) return clamp({ scale: 2.5, x: 0, y: 0 });
      // Zoom towards the tapped point.
      const offsetX = clientX - (box.left + box.width / 2);
      const offsetY = clientY - (box.top + box.height / 2);
      return clamp({ scale: 2.5, x: -offsetX * 1.5, y: -offsetY * 1.5 });
    });
  };

  const distance = (touches: React.TouchList) =>
    Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);

  const onButton = (event: ReactTouchEvent) => event.target instanceof Element && event.target.closest("button") !== null;

  const onTouchStart = (event: ReactTouchEvent) => {
    if (onButton(event)) return;
    const touch = event.touches[0]!;
    gesture.current = {
      distance: event.touches.length > 1 ? distance(event.touches) : 0,
      scale: view.scale,
      x: view.x,
      y: view.y,
      px: touch.clientX,
      py: touch.clientY,
      moved: false,
    };
  };

  const onTouchMove = (event: ReactTouchEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (event.touches.length > 1) {
      if (!g.distance) {
        g.distance = distance(event.touches);
        g.scale = view.scale;
        return;
      }
      g.moved = true;
      setView((current) => clamp({ ...current, scale: g.scale * (distance(event.touches) / g.distance) }));
      return;
    }
    const touch = event.touches[0]!;
    const dx = touch.clientX - g.px;
    const dy = touch.clientY - g.py;
    if (Math.abs(dx) + Math.abs(dy) > 6) g.moved = true;
    if (view.scale > 1) setView(clamp({ scale: view.scale, x: g.x + dx, y: g.y + dy }));
  };

  const onTouchEnd = (event: ReactTouchEvent) => {
    const g = gesture.current;
    if (!g || event.touches.length > 0) return;
    gesture.current = null;
    const touch = event.changedTouches[0]!;
    const dx = touch.clientX - g.px;
    const dy = touch.clientY - g.py;
    if (!g.moved) {
      // No synthetic click / dblclick after a tap: the double-tap is handled here.
      event.preventDefault();
      const now = Date.now();
      if (now - lastTap.current < 300) {
        lastTap.current = 0;
        toggleZoom(touch.clientX, touch.clientY);
      } else lastTap.current = now;
      return;
    }
    if (view.scale === 1 && !g.distance && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1);
  };

  return (
    <div
      ref={boxRef}
      className="relative size-full touch-none overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onDoubleClick={(event) => toggleZoom(event.clientX, event.clientY)}
    >
      <div
        className={cn("size-full", !gesture.current && "transition-transform duration-200 ease-out motion-reduce:transition-none")}
        style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
      >
        <PhotoView photo={photo} sizes="size-full" className="bg-transparent" imgClassName="object-contain" />
      </div>
      <StageButton
        label={view.scale > 1 ? "Uzaklaştır" : "Yakınlaştır"}
        onClick={() => toggleZoom()}
        className="absolute bottom-3 right-3 z-10"
      >
        {view.scale > 1 ? <ZoomOut className="size-5" aria-hidden /> : <ZoomIn className="size-5" aria-hidden />}
      </StageButton>
    </div>
  );
};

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
            <ZoomStage key={index} photo={photos[index]} onSwipe={step} />
            {photos.length > 1 && (
              <>
                <StageButton label="Önceki fotoğraf" onClick={() => step(-1)} className="absolute left-3 top-1/2 z-10 hidden -translate-y-1/2 sm:inline-flex sm:left-5">
                  <ChevronLeft className="size-5" aria-hidden />
                </StageButton>
                <StageButton label="Sonraki fotoğraf" onClick={() => step(1)} className="absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 sm:inline-flex sm:right-5">
                  <ChevronRight className="size-5" aria-hidden />
                </StageButton>
              </>
            )}
          </div>
          {photos.length > 1 && (
            <ul className="flex gap-2 overflow-x-auto px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-center" aria-label="Fotoğraf seç">
              {photos.map((photo, i) => (
                <li key={photoKey(photo, i)} className="w-16 shrink-0 sm:w-20">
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
  category,
  dimmed,
  badges,
}: {
  photos: Photo[];
  title: string;
  /** Shown as an icon when the listing has no photo. */
  category?: ListingCategory;
  dimmed?: boolean;
  badges?: ReactNode;
}) => {
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const count = photos.length;
  const current = Math.min(active, Math.max(0, count - 1));
  const step = (delta: number) => setActive((current + delta + count) % count);
  const swipe = useSwipe((direction) => count > 1 && step(direction));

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
          {...swipe.handlers}
          onClick={() => {
            if (swipe.swiped.current) {
              swipe.swiped.current = false;
              return;
            }
            if (count > 0) setViewer(current);
          }}
          disabled={count === 0}
          aria-label={count > 0 ? `Fotoğrafı büyüt: ${photos[current]?.alt ?? title}` : "Fotoğraf yok"}
          className="block w-full cursor-zoom-in touch-pan-y select-none disabled:cursor-default"
        >
          <PhotoView
            photo={photos[current]}
            fallback={category ? <CategoryPlaceholder category={category} /> : undefined}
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
