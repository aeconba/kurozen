"use client";

import { clear, createStore, del, get, set } from "idb-keyval";
import { useEffect, useState } from "react";
import { newId } from "./domain";
import { fallbackPhotoType } from "./photo-alpha";
import type { Photo } from "./types";
import { withBase } from "@/lib/base-path";
import { apiPost, apiUrl, ApiError } from "./api";

/**
 * Demo fotoğraf deposu: yüklenen görseller küçültülüp bu tarayıcının
 * IndexedDB'sinde saklanır. Canlıda bir nesne depolamaya (S3, R2 vb.) yüklenmeli.
 */

const MAX_EDGE = 1600;

let store: ReturnType<typeof createStore> | null = null;
const photoStore = () => (store ??= createStore("kurozen-demo", "photos"));

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

const downscale = async (file: File): Promise<Blob> => {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`${file.name} açılamadı. Dosya bozuk olabilir; başka bir fotoğraf dene.`);
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Browsers that cannot encode WebP (Safari) silently return a large PNG instead: use JPEG there, PNG for cut-outs.
  const webp = await canvasToBlob(canvas, "image/webp", 0.85);
  const fallback = () => {
    const rgba = context?.getImageData(0, 0, canvas.width, canvas.height).data;
    return rgba ? fallbackPhotoType(rgba) : "image/jpeg";
  };
  const blob = webp?.type === "image/webp" ? webp : await canvasToBlob(canvas, fallback(), 0.85);
  if (!blob) throw new Error(`${file.name} işlenemedi.`);
  return blob;
};

export const storePhoto = async (file: File, alt: string): Promise<Photo> => {
  const blob = await downscale(file);
  const id = newId("ph");
  try {
    await set(id, blob, photoStore());
  } catch {
    throw new Error("Fotoğraf kaydedilemedi. Tarayıcı depolama alanı dolmuş olabilir.");
  }
  return { kind: "stored", id, alt };
};

export const removePhotos = async (photos: Photo[]) => {
  await Promise.all(photos.filter((photo) => photo.kind === "stored").map((photo) => del(photo.id, photoStore())));
};

export const clearPhotos = () => clear(photoStore());

type PhotoState = { src: string | null; status: "loading" | "ready" | "missing" };

export const serverPhotoSrc = (photo: { id: string; key?: string }) =>
  apiUrl("photos/get", { id: photo.id, k: photo.key });

export const usePhotoSrc = (photo: Photo | undefined): PhotoState => {
  const staticSrc =
    photo?.kind === "url" ? withBase(photo.src) : photo?.kind === "server" ? serverPhotoSrc(photo) : null;
  const storedId = photo?.kind === "stored" ? photo.id : null;
  const [loaded, setLoaded] = useState<{ id: string; state: PhotoState } | null>(null);

  useEffect(() => {
    if (!storedId) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    get<Blob>(storedId, photoStore())
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setLoaded({ id: storedId, state: { src: null, status: "missing" } });
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ id: storedId, state: { src: objectUrl, status: "ready" } });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: storedId, state: { src: null, status: "missing" } });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [storedId]);

  if (!photo) return { src: null, status: "missing" };
  if (staticSrc) return { src: staticSrc, status: "ready" };
  if (loaded && loaded.id === storedId) return loaded.state;
  return { src: null, status: "loading" };
};

/** Loadable addresses for several photos at once (drawing on a canvas), null where one is missing; call `release` when done. */
export const photoUrls = async (photos: Photo[]): Promise<{ srcs: (string | null)[]; release: () => void }> => {
  const made: string[] = [];
  const srcs = await Promise.all(
    photos.map(async (photo) => {
      if (photo.kind === "url") return withBase(photo.src);
      if (photo.kind === "server") return serverPhotoSrc(photo);
      const blob = await get<Blob>(photo.id, photoStore()).catch(() => undefined);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      made.push(url);
      return url;
    }),
  );
  return { srcs, release: () => made.forEach((url) => URL.revokeObjectURL(url)) };
};

/* --------------------------------- Uploads -------------------------------- */

type Upload = { id: string; claim: string };

const uploadBlob = async (blob: Blob, scope: "listing" | "offer") => {
  const result = await apiPost<Upload>(`photos/upload`, blob, { scope });
  return result;
};

const storedBlob = async (photo: Photo) => {
  if (photo.kind !== "stored") return null;
  const blob = await get<Blob>(photo.id, photoStore());
  if (!blob) throw new ApiError(0, "Bir fotoğraf bu tarayıcıda bulunamadı. Kaldırıp yeniden ekle.");
  return blob;
};

/** Admin: uploads draft photos as public listing photos and returns the photos to save on the listing. */
export const uploadListingPhotos = async (photos: Photo[]): Promise<Photo[]> => {
  const result: Photo[] = [];
  for (const photo of photos) {
    const blob = await storedBlob(photo);
    if (!blob) {
      result.push(photo);
      continue;
    }
    const { id } = await uploadBlob(blob, "listing");
    result.push({ kind: "server", id, alt: photo.alt });
  }
  return result;
};

/** Customer: uploads draft photos privately; the claim codes attach them to the offer that is sent next. */
export const uploadOfferPhotos = async (photos: Photo[]) => {
  const result: Array<{ id: string; claim: string; alt: string }> = [];
  for (const photo of photos) {
    const blob = await storedBlob(photo);
    if (!blob) throw new ApiError(0, "Fotoğraflar yeniden eklenmeli.");
    const { id, claim } = await uploadBlob(blob, "offer");
    result.push({ id, claim, alt: photo.alt });
  }
  return result;
};

/** Admin: shrinks a picked file and uploads it as a public photo (blog covers and pictures in a post). */
export const uploadPublicPhoto = async (file: File, alt: string): Promise<{ kind: "server"; id: string; alt: string }> => {
  const { id } = await uploadBlob(await downscale(file), "listing");
  return { kind: "server", id, alt };
};
