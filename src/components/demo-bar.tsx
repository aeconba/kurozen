"use client";

import Link from "next/link";
import { markStorageNoticeSeen, useStorageNoticeSeen } from "@/lib/client-store";
import { Button } from "./ui/button";
import { serverMode } from "@/lib/api";

/** The demo build's notice. The server build keeps real data, so it shows nothing. */
export const DemoBar = () =>
  serverMode ? null : (
  <aside aria-label="Demo bildirimi" className="bg-inverse text-inverse-fg">
    <p className="mx-auto max-w-7xl px-4 py-2 text-center text-xs sm:px-6 lg:px-8">
      <span className="font-semibold">Demo sürüm.</span> İlanlar ve teklifler örnektir, veriler yalnızca bu tarayıcıda
      saklanır.{" "}
      <Link href="/demo-hakkinda/" className="font-semibold underline underline-offset-2">
        Ayrıntılar
      </Link>
    </p>
  </aside>
);

/** One-time note about storage. Only strictly necessary storage is used, so no consent is asked. */
export const StorageNotice = () => {
  const seen = useStorageNoticeSeen();
  if (seen !== false) return null;
  return (
    <aside
      aria-label="Depolama bilgilendirmesi"
      className="fixed inset-x-3 bottom-3 z-40 rounded-xl border border-line bg-canvas p-4 shadow-xl sm:inset-x-auto sm:left-4 sm:max-w-sm"
    >
      <p className="text-sm leading-relaxed text-muted">
        Bu site yalnızca çalışması için gerekli tarayıcı depolamasını kullanır (
        {serverMode ? "tema tercihi, oturum ve teklif takip anahtarları" : "tema tercihi, oturum ve demo verileri"}).
        Analiz ya da reklam çerezi kullanılmaz.{" "}
        <Link href="/yasal/cerez/" className="font-semibold text-fg underline underline-offset-2">
          Çerez Politikası
        </Link>
      </p>
      <Button size="sm" className="mt-3" onClick={markStorageNoticeSeen}>
        Anladım
      </Button>
    </aside>
  );
};
