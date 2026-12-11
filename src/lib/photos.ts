"use client";

import { clear, createStore, del, get, set } from "idb-keyval";
import { useEffect, useState } from "react";
import { newId } from "./domain";
import type { Photo } from "./types";
import { withBase } from "@/lib/base-path";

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
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = (await canvasToBlob(canvas, "image/webp", 0.85)) ?? (await canvasToBlob(canvas, "image/jpeg", 0.85));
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

export const usePhotoSrc = (photo: Photo | undefined): PhotoState => {
  const staticSrc = photo?.kind === "url" ? withBase(photo.src) : null;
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
