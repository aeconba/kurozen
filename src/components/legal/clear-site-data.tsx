"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { clearPhotos } from "@/lib/photos";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Notice } from "../ui/states";

/** Deletes everything this site stored in the browser (the "cookie preferences" control). */
export const ClearSiteData = () => {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  const clearAll = async () => {
    for (const area of [localStorage, sessionStorage]) {
      Object.keys(area)
        .filter((key) => key.startsWith("kurozen:"))
        .forEach((key) => area.removeItem(key));
    }
    await clearPhotos().catch(() => undefined);
    setOpen(false);
    setDone(true);
    window.setTimeout(() => window.location.reload(), 1200);
  };

  return (
    <div className="not-prose my-6 flex flex-col gap-3">
      {done ? (
        <Notice tone="ok" live>
          Bu tarayıcıdaki site verileri silindi. Sayfa yenileniyor…
        </Notice>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
          <Trash2 className="size-4" aria-hidden />
          Bu tarayıcıdaki site verilerini sil
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="Site verilerini sil" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          Tema tercihin, oturumun, taslakların, demo teklif ve ilanların ve yüklediğin fotoğraflar bu tarayıcıdan silinecek.
          Oturumun kapanır ve örnek veriler yeniden yüklenir.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={() => void clearAll()}>
            Verileri sil
          </Button>
        </div>
      </Dialog>
    </div>
  );
};
