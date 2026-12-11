"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { resetDb, useDb } from "@/lib/client-store";
import { formatDateTime } from "@/lib/labels";
import { clearPhotos } from "@/lib/photos";
import { OfferStatusBadge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { LoadingBlock } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";

export const AdminOverview = () => {
  const db = useDb();
  const toast = useToast();
  const [confirmReset, setConfirmReset] = useState(false);

  if (!db) return <LoadingBlock />;

  const stats = [
    { label: "İncelenecek teklif", value: db.offers.filter((o) => o.status === "inceleniyor").length, href: "/yonetim/teklifler/?durum=inceleniyor" },
    { label: "Bilgi beklenen", value: db.offers.filter((o) => o.status === "bilgi-bekleniyor").length, href: "/yonetim/teklifler/?durum=bilgi-bekleniyor" },
    { label: "Yayındaki ilan", value: db.listings.filter((l) => l.status === "yayinda").length, href: "/yonetim/ilanlar/?durum=yayinda" },
    { label: "Yeni ilgi bildirimi", value: db.interests.filter((i) => !i.handled).length, href: "/yonetim/ilgi/" },
    { label: "Bekleyen parça talebi", value: db.requests.filter((r) => !r.handled).length, href: "/yonetim/talepler/" },
  ];
  const recent = [...db.offers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);

  const reset = async () => {
    await clearPhotos().catch(() => undefined);
    resetDb();
    setConfirmReset(false);
    toast("Demo verileri sıfırlandı");
  };

  return (
    <>
      <AdminPageHeader title="Genel bakış" description="Tekliflerin ve ilanların özeti." />

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {stats.map((stat) => (
          <li key={stat.label}>
            <Link href={stat.href} className="group flex flex-col rounded-xl border border-line p-5 transition-colors hover:border-line-strong hover:bg-surface">
              <span className="text-sm text-muted">{stat.label}</span>
              <span className="mt-3 flex items-end justify-between font-display text-4xl font-bold tabular-nums">
                {stat.value}
                <ArrowRight className="mb-1.5 size-4 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="son-hareketler" className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <h2 id="son-hareketler" className="font-display text-lg font-bold">
            Son güncellenen teklifler
          </h2>
          <Link href="/yonetim/teklifler/" className="text-sm font-semibold underline-offset-4 hover:underline">
            Tümü
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Henüz teklif yok.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {recent.map((offer) => (
              <li key={offer.id}>
                <Link href={`/yonetim/teklif/?id=${offer.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface">
                  <span className="w-28 shrink-0 font-display text-xs font-semibold tabular-nums text-subtle">{offer.number}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{offer.fields.title}</span>
                  <span className="hidden text-xs text-subtle md:inline">{formatDateTime(offer.updatedAt)}</span>
                  <OfferStatusBadge status={offer.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="demo-araclari" className="mt-12 rounded-xl border border-dashed border-line-strong p-5 sm:p-6">
        <h2 id="demo-araclari" className="font-display text-lg font-bold">
          Demo araçları
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">
          Demoyu baştan denemek için tüm teklifleri, ilanları ve ilgi bildirimlerini bu tarayıcıdan silip örnek verileri
          yeniden yükleyebilirsin.
        </p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirmReset(true)}>
          <RotateCcw className="size-4" aria-hidden />
          Demo verilerini sıfırla
        </Button>
      </section>

      <Dialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Demo verilerini sıfırla" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {db.offers.length} teklif, {db.listings.length} ilan, {db.interests.length} ilgi bildirimi, {db.requests.length} parça talebi ve yüklenen tüm fotoğraflar
          bu tarayıcıdan silinecek; yerine örnek veriler yüklenecek. Bu işlem geri alınamaz.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmReset(false)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={() => void reset()}>
            Verileri sıfırla
          </Button>
        </div>
      </Dialog>
    </>
  );
};
