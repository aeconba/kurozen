"use client";

import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { storePhoto } from "@/lib/photos";
import type { Photo } from "@/lib/types";
import { ACCEPTED_PHOTO_TYPES, MAX_PHOTO_MB, MAX_PHOTOS, validatePhotoFile } from "@/lib/validation";
import { PhotoView } from "../photo";
import { IconButton } from "../ui/button";
import { cn } from "../ui/cn";

type PhotoPickerProps = {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  /** Called with photos the user removed, so the caller can delete stored blobs when safe. */
  onRemove?: (photo: Photo) => void;
  altPrefix: string;
  error?: string;
  label?: string;
  max?: number;
  /** The first photo is the cover (listing and offer photos); off for test screens. */
  cover?: boolean;
};

const photoKey = (photo: Photo, index: number) => (photo.kind === "url" ? `${photo.src}-${index}` : photo.id);

export const PhotoPicker = ({ photos, onChange, onRemove, altPrefix, error, label = "Fotoğraflar", max = MAX_PHOTOS, cover = true }: PhotoPickerProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [processing, setProcessing] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const remaining = max - photos.length;

  const addFiles = async (files: File[]) => {
    const issues: string[] = [];
    const accepted: File[] = [];
    for (const file of files) {
      const problem = validatePhotoFile(file);
      if (problem) issues.push(problem);
      else accepted.push(file);
    }
    if (accepted.length > remaining) {
      issues.push(`En fazla ${max} fotoğraf ekleyebilirsin; ${accepted.length - Math.max(remaining, 0)} dosya eklenmedi.`);
    }
    const toProcess = accepted.slice(0, Math.max(remaining, 0));
    setProblems(issues);
    if (toProcess.length === 0) return;

    setProcessing(toProcess.length);
    const stored: Photo[] = [];
    for (const [index, file] of toProcess.entries()) {
      try {
        stored.push(await storePhoto(file, `${altPrefix} fotoğrafı ${photos.length + index + 1}`));
      } catch (problem) {
        issues.push(problem instanceof Error ? problem.message : `${file.name} eklenemedi.`);
      }
      setProcessing((count) => count - 1);
    }
    setProblems([...issues]);
    onChange([...photos, ...stored]);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void addFiles(Array.from(event.dataTransfer.files));
  };

  const remove = (index: number) => {
    const photo = photos[index];
    if (!photo) return;
    onChange(photos.filter((_, i) => i !== index));
    onRemove?.(photo);
  };

  const makeCover = (index: number) => {
    const photo = photos[index];
    if (!photo) return;
    onChange([photo, ...photos.filter((_, i) => i !== index)]);
  };

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <p id={`${id}-label`} className="text-sm font-medium">
          {label}
        </p>
        <p className="text-xs tabular-nums text-subtle">
          {photos.length} / {max}
        </p>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
          dragging ? "border-fg bg-raised" : error ? "border-danger" : "border-line-strong",
        )}
      >
        <ImagePlus className="size-7 text-subtle" strokeWidth={1.5} aria-hidden />
        <div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={remaining <= 0}
            aria-describedby={[hintId, error ? errorId : ""].filter(Boolean).join(" ")}
            className="font-display text-sm font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-50"
          >
            Fotoğraf seç
          </button>
          <span className="text-sm text-muted"> ya da buraya sürükle</span>
        </div>
        <p id={hintId} className="text-xs text-subtle">
          JPG, PNG veya WebP · dosya başına en fazla {MAX_PHOTO_MB} MB · en fazla {max} fotoğraf.{cover && " İlk fotoğraf kapak olur."}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_PHOTO_TYPES.join(",")}
          multiple
          hidden
          aria-labelledby={`${id}-label`}
          onChange={(event) => {
            void addFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </div>

      {error && (
        <p id={errorId} className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}

      {problems.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-[13px] text-danger">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      {(photos.length > 0 || processing > 0) && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" aria-label="Eklenen fotoğraflar">
          {photos.map((photo, index) => (
            <li key={photoKey(photo, index)} className="group relative overflow-hidden rounded-lg border border-line">
              <PhotoView photo={photo} />
              {cover && index === 0 && (
                <span className="absolute left-2 top-2 rounded-full bg-inverse px-2 py-0.5 text-[11px] font-semibold text-inverse-fg">
                  Kapak
                </span>
              )}
              <div className="absolute right-1.5 top-1.5 flex gap-1">
                {cover && index > 0 && (
                  <IconButton label={`${index + 1}. fotoğrafı kapak yap`} onClick={() => makeCover(index)} className="size-8 bg-canvas/90 hover:bg-canvas">
                    <Star className="size-4" aria-hidden />
                  </IconButton>
                )}
                <IconButton label={`${index + 1}. fotoğrafı kaldır`} onClick={() => remove(index)} className="size-8 bg-canvas/90 text-danger hover:bg-canvas">
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </div>
            </li>
          ))}
          {Array.from({ length: processing }, (_, index) => (
            <li key={`isleniyor-${index}`} className="flex aspect-[4/3] items-center justify-center rounded-lg border border-line bg-raised">
              <Loader2 className="size-5 animate-spin text-subtle" aria-hidden />
              <span className="sr-only">Fotoğraf işleniyor</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
