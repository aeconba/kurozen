"use client";

import { ArrowLeft, FileX, Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useIsAdmin } from "@/lib/admin-session";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import { hasReport, warrantyLabel } from "@/lib/inspection";
import { categoryLabel, conditionLabel, formatDate, formatPrice } from "@/lib/labels";
import { site } from "@/lib/site-config";
import { Logo } from "../brand";
import { PhotoView } from "../photo";
import { Button, ButtonLink } from "../ui/button";
import { EmptyState, Skeleton } from "../ui/states";
import { PassportTimeline, SerialTail, usePassport } from "./device-passport";
import { InspectionItems, inspectionCounts } from "./inspection-report";

/** The QR code links the paper back to the live listing; drawn in the browser, nothing leaves the page. */
const useQr = (text: string) => {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    import("qrcode")
      .then(({ toDataURL }) => toDataURL(text, { margin: 1, width: 240, errorCorrectionLevel: "M", color: { dark: "#0a0a0a", light: "#ffffff" } }))
      .then((url) => live && setSrc(url))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [text]);
  return src;
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-b-0">
    <dt className="text-muted">{label}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
);

export const PrintableReport = () => {
  const db = useDb();
  const admin = useIsAdmin();
  const id = useSearchParams().get("id") ?? "";
  const listing = db?.listings.find((item) => item.id === id);
  const visible = Boolean(listing && (isPublic(listing) || admin));
  const passport = usePassport(visible ? id : "");
  const listingUrl = `${site.url}/ilan/?id=${encodeURIComponent(id)}`;
  const qr = useQr(listingUrl);

  useEffect(() => {
    if (listing) document.title = `Kontrol raporu · ${listing.title} · Kurozen Gear`;
  }, [listing]);

  if (!db) return <Skeleton className="my-10 h-96 w-full rounded-2xl" />;
  const report = listing?.inspection;
  if (!listing || !visible || !report || !hasReport(listing)) {
    return (
      <div className="py-16">
        <EmptyState
          icon={FileX}
          title="Rapor bulunamadı"
          action={
            <ButtonLink href={listing && visible ? `/ilan/?id=${listing.id}` : "/ilanlar/"} variant="secondary">
              {listing && visible ? "İlana dön" : "İlanlara dön"}
            </ButtonLink>
          }
        >
          Bu ilan için kontrol raporu yok ya da ilan kaldırılmış.
        </EmptyState>
      </div>
    );
  }

  const { total, ok } = inspectionCounts(report.items);
  const warranty = warrantyLabel(listing.kzWarrantyDays);

  return (
    <div data-print-page className="mx-auto max-w-3xl py-8 print:max-w-none print:py-0">
      <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/ilan/?id=${listing.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          İlana dön
        </Link>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden />
          Yazdır ya da PDF kaydet
        </Button>
      </div>

      <article className="rounded-2xl border border-line bg-canvas p-6 sm:p-10 print:rounded-none print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
          <div>
            <Logo size="md" className="print:hidden" />
            <Logo size="md" tone="black" label="" className="hidden print:inline-flex" />
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight">Kontrol Raporu</h1>
            <p className="mt-1 text-sm text-muted">
              {formatDate(report.checkedAt)} · Kontrol eden: {report.checkedBy}
            </p>
          </div>
          <figure className="flex shrink-0 flex-col items-center gap-1.5">
            {qr ? (
              <img src={qr} alt="İlan sayfasının QR kodu" width={112} height={112} className="size-28 rounded-md border border-line bg-white p-1" />
            ) : (
              <Skeleton className="size-28 rounded-md" />
            )}
            <figcaption className="text-[11px] text-subtle">İlanı aç</figcaption>
          </figure>
        </header>

        <section aria-label="Ürün" className="grid gap-6 border-b border-line py-6 sm:grid-cols-[1fr_220px]">
          <div className="min-w-0">
            <p className="eyebrow">
              {listing.brand ? `${listing.brand} · ` : ""}
              {categoryLabel[listing.category]}
            </p>
            <p className="mt-2 font-display text-xl font-bold leading-snug">{listing.title}</p>
            <dl className="mt-4">
              <Row label="Kondisyon">{conditionLabel[listing.condition]}</Row>
              <Row label="Fiyat">{formatPrice(listing.price)}</Row>
              <Row label="Kurozen garantisi">{warranty ? `${warranty.replace(" Kurozen garantisi", "")}, teslim gününden` : "Yok (olduğu gibi)"}</Row>
              {passport?.serialTail && <Row label="Seri no (son 4)">••••{passport.serialTail}</Row>}
            </dl>
          </div>
          {listing.photos[0] && (
            <div className="overflow-hidden rounded-lg border border-line print:hidden sm:print:block">
              <PhotoView photo={listing.photos[0]} alt={listing.title} />
            </div>
          )}
        </section>

        <section aria-labelledby="rapor-sonuclari" className="py-6">
          <h2 id="rapor-sonuclari" className="font-display text-lg font-bold">
            Sonuçlar
          </h2>
          <p className="mt-1 text-sm text-muted">
            {total} madde kontrol edildi, {ok} madde sorunsuz.
          </p>
          {report.summary && <p className="mt-3 text-sm leading-relaxed">{report.summary}</p>}
          <InspectionItems items={report.items} className="mt-4 print:break-inside-auto" />
        </section>

        {report.photos.length > 0 && (
          <section aria-labelledby="test-ekranlari" className="break-inside-avoid border-t border-line py-6">
            <h2 id="test-ekranlari" className="font-display text-lg font-bold">
              Test Ekranları
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {report.photos.map((photo, index) => (
                <li key={index} className="overflow-hidden rounded-lg border border-line">
                  <PhotoView photo={photo} alt={`Test ekranı ${index + 1}`} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {passport && passport.events.length > 0 && (
          <section aria-labelledby="rapor-cihaz-gecmisi" className="break-inside-avoid border-t border-line py-6">
            <h2 id="rapor-cihaz-gecmisi" className="font-display text-lg font-bold">
              Cihaz Geçmişi
            </h2>
            {passport.serialTail && (
              <div className="mt-2">
                <SerialTail tail={passport.serialTail} />
              </div>
            )}
            <PassportTimeline passport={passport} currentId={listing.id} className="ml-2.5 mt-4" />
          </section>
        )}

        <footer className="border-t border-line pt-5 text-xs leading-relaxed text-subtle">
          <p>
            Rapor, kontrol tarihindeki durumu ve yalnızca listelenen testleri gösterir. Garanti koşulları:{" "}
            {site.url.replace("https://", "")}/garanti/
          </p>
          <p className="mt-1">
            İlan:{" "}
            <span data-testid="rapor-ilan-baglantisi" className="break-all">
              {listingUrl}
            </span>
          </p>
        </footer>
      </article>
    </div>
  );
};
