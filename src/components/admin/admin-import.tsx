"use client";

import { UploadCloud } from "lucide-react";
import { useMemo, useState } from "react";
import { serverMode, errorText } from "@/lib/api";
import { mutateDb, readLocalDemoDb, useDb } from "@/lib/client-store";
import { uploadListingPhotos } from "@/lib/photos";
import { flushServerDb, serverHas } from "@/lib/server-db";
import type { Listing, Photo } from "@/lib/types";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";
import { Panel } from "./admin-ui";

const IMPORTED_KEY = "kurozen:aktarilan-ilanlar";

const importedIds = (): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(IMPORTED_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};

/** Uploads the photos that are still in this browser; a photo whose file is gone is left out. */
const uploadAvailable = async (photos: Photo[]) => {
  const result: Photo[] = [];
  let skipped = 0;
  for (const photo of photos) {
    if (photo.kind === "stored") {
      try {
        result.push(...(await uploadListingPhotos([photo])));
      } catch {
        skipped += 1;
      }
    } else {
      result.push(photo);
    }
  }
  return { photos: result, skipped };
};

/**
 * Before the server existed, listings made in the panel lived only in that browser. This moves the real ones
 * (not the sample data) to the server as drafts, so they can be checked and published. Demo offers are not moved:
 * they were made with the on-screen demo code and are not real customer submissions.
 */
export const LocalListingsImport = () => {
  const db = useDb();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const candidates = useMemo(() => {
    if (!serverMode || !db) return [];
    const local = readLocalDemoDb();
    if (!local) return [];
    const onServer = new Set(db.listings.map((listing) => listing.id));
    const imported = new Set(importedIds());
    return local.listings.filter((listing) => !listing.isSample && !onServer.has(listing.id) && !imported.has(listing.id));
  }, [db]);

  if (!candidates.length || done) return null;

  const run = async () => {
    setBusy(true);
    try {
      const prepared: Listing[] = [];
      let skipped = 0;
      for (const listing of candidates) {
        const upload = await uploadAvailable(listing.photos);
        skipped += upload.skipped;
        prepared.push({ ...listing, photos: upload.photos, status: "taslak", soldAt: null });
      }
      mutateDb((current) => ({ ...current, listings: [...prepared, ...current.listings] }));
      await flushServerDb();
      if (!prepared.every((listing) => serverHas("listing", listing.id))) return;
      localStorage.setItem(IMPORTED_KEY, JSON.stringify([...importedIds(), ...prepared.map((listing) => listing.id)]));
      setDone(true);
      toast(
        `${prepared.length} ilan taslak olarak sunucuya aktarıldı${skipped ? `; ${skipped} fotoğraf bu tarayıcıda bulunamadı` : ""}.`,
      );
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Bu tarayıcıdaki ilanlar">
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-muted">
          Sunucu kurulmadan önce bu tarayıcıda oluşturduğun <strong className="text-fg">{candidates.length} ilan</strong>{" "}
          var. Sunucuya taslak olarak aktarabilirsin; kontrol edip yayınlarsın. Örnek veriler ve demo teklifler
          aktarılmaz.
        </p>
        <Button onClick={() => void run()} disabled={busy} className="shrink-0">
          <UploadCloud className="size-4" aria-hidden />
          {busy ? "Aktarılıyor…" : "Sunucuya aktar"}
        </Button>
      </div>
    </Panel>
  );
};
