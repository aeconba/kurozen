"use client";

import { ArrowLeft, Check, FileX, Minus, Printer, ServerOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { saleChecklistLabel, type Sale, type SaleChecklist } from "@/lib/aftersale";
import { apiGet, errorText, serverMode } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/labels";
import { site } from "@/lib/site-config";
import { formatPhoneIntl } from "@/lib/validation";
import { Logo } from "../brand";
import { Button, ButtonLink } from "../ui/button";
import { AdminPageHeader } from "./admin-shell";
import { EmptyState, Notice, Skeleton } from "../ui/states";

type Device = { serial: string } | null;

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-b-0">
    <dt className="text-muted">{label}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
);

const Signature = ({ title, name }: { title: string; name: string }) => (
  <div className="flex flex-col gap-1">
    <p className="text-sm font-semibold">{title}</p>
    <p className="min-h-10 text-sm text-muted">{name}</p>
    <div className="mt-10 border-t border-line-strong pt-1.5 text-xs text-subtle">İmza</div>
  </div>
);

const dateOnly = (day: string) => formatDate(`${day}T12:00:00`);

/** The paper both sides sign at handover: what was sold, what came with it, what was checked, the warranty. */
export const AdminSaleSheet = () => {
  const listingId = useSearchParams().get("listingId") ?? "";
  const [sale, setSale] = useState<Sale | null>();
  const [device, setDevice] = useState<Device>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!serverMode || !listingId) return;
    let live = true;
    Promise.all([
      apiGet<{ sale: Sale | null }>("admin/sale", { listingId }),
      apiGet<{ device: Device }>("admin/device", { id: listingId }).catch(() => ({ device: null })),
    ])
      .then(([found, info]) => {
        if (!live) return;
        setSale(found.sale);
        setDevice(info.device);
      })
      .catch((reason) => live && setError(errorText(reason)));
    return () => {
      live = false;
    };
  }, [listingId]);

  useEffect(() => {
    if (!sale) return;
    const previous = document.title;
    document.title = `Teslim tutanağı · ${sale.number} · Kurozen Gear`;
    return () => {
      document.title = previous;
    };
  }, [sale]);

  const back = `/yonetim/ilan/?id=${encodeURIComponent(listingId)}`;
  if (!serverMode || !listingId) {
    return (
      <>
        <AdminPageHeader title="Teslim Tutanağı" />
        <EmptyState
          icon={serverMode ? FileX : ServerOff}
          title={serverMode ? "Önce bir ilan seç" : "Bu sayfa sunucu gerektirir"}
          action={serverMode ? <ButtonLink href="/yonetim/ilanlar/">İlanlara git</ButtonLink> : undefined}
        >
          {serverMode
            ? "Teslim tutanağı satılan bir ilanın sayfasından açılır."
            : "Teslim tutanağı kurozen.tr üzerindeki satış kayıtlarından hazırlanır; demo sürümünde yoktur."}
        </EmptyState>
      </>
    );
  }
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (sale === undefined) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (sale === null) {
    return (
      <EmptyState icon={FileX} title="Satış kaydı bulunamadı" action={<ButtonLink href={back}>İlana dön</ButtonLink>}>
        Önce ilan sayfasındaki &quot;Satış kaydı&quot; bölümünü doldur.
      </EmptyState>
    );
  }

  return (
    <div data-print-page className="mx-auto max-w-3xl print:max-w-none">
      <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={back} className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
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
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight">Teslim Tutanağı</h1>
            <p className="mt-1 text-sm text-muted">
              {sale.number} · {dateOnly(sale.deliveredAt)}
            </p>
          </div>
          <div className="text-right text-xs leading-relaxed text-muted">
            {site.business.legalName && <p className="font-semibold text-fg">{site.business.legalName}</p>}
            {site.business.address && <p>{site.business.address}</p>}
            {site.business.mersis && <p>MERSİS: {site.business.mersis}</p>}
            <p>{site.url.replace("https://", "")}</p>
          </div>
        </header>

        <div className="grid gap-x-10 border-b border-line py-6 sm:grid-cols-2">
          <section aria-labelledby="tutanak-urun">
            <h2 id="tutanak-urun" className="eyebrow">
              Ürün
            </h2>
            <p className="mt-2 font-display text-lg font-bold leading-snug">{sale.listingTitle}</p>
            <dl className="mt-3">
              {device?.serial && <Row label="Seri numarası">{device.serial}</Row>}
              <Row label="Satış fiyatı">{formatPrice(sale.price)}</Row>
              <Row label="Aksesuarlar">{sale.accessories || "Yok"}</Row>
            </dl>
          </section>
          <section aria-labelledby="tutanak-alici" className="mt-6 sm:mt-0">
            <h2 id="tutanak-alici" className="eyebrow">
              Alıcı
            </h2>
            <dl className="mt-2">
              <Row label="Ad soyad">{sale.name}</Row>
              {sale.phone && <Row label="Telefon">{formatPhoneIntl(sale.phone)}</Row>}
              {sale.email && <Row label="E-posta">{sale.email}</Row>}
              <Row label="Teslim tarihi">{dateOnly(sale.deliveredAt)}</Row>
            </dl>
          </section>
        </div>

        <section aria-labelledby="tutanak-kontrol" className="border-b border-line py-6">
          <h2 id="tutanak-kontrol" className="eyebrow">
            Teslimde Birlikte Yapılanlar
          </h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {(Object.keys(saleChecklistLabel) as Array<keyof SaleChecklist>).map((key) => (
              <li key={key} className="flex items-center gap-2.5">
                {sale.checklist[key] ? (
                  <Check className="size-4 shrink-0 text-ok" aria-hidden />
                ) : (
                  <Minus className="size-4 shrink-0 text-subtle" aria-hidden />
                )}
                <span className={sale.checklist[key] ? "" : "text-muted"}>{saleChecklistLabel[key]}</span>
                <span className="sr-only">{sale.checklist[key] ? "yapıldı" : "yapılmadı"}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="tutanak-garanti" className="border-b border-line py-6 text-sm leading-relaxed">
          <h2 id="tutanak-garanti" className="eyebrow">
            Kurozen Garantisi
          </h2>
          {sale.warrantyUntil ? (
            <p className="mt-2">
              Teslimden itibaren <strong>{sale.warrantyDays} gün</strong>; son gün{" "}
              <strong>{dateOnly(sale.warrantyUntil)}</strong>. Kontrol raporunda yazmayan bir arıza çıkarsa ürün
              incelenir; onarım, değişim ya da ayıplı üründe geri alım yapılır.
            </p>
          ) : (
            <p className="mt-2">
              Ürün Kurozen garantisi olmadan, olduğu gibi satıldı. Bilinen kusurlar kontrol raporunda yazılıdır.
            </p>
          )}
          <p className="mt-2 text-muted">
            Fikir değişikliği nedeniyle iade yoktur. Yasal hakların saklıdır. Koşulların tamamı:{" "}
            {site.url.replace("https://", "")}/garanti/
          </p>
        </section>

        <div className="grid grid-cols-2 gap-10 pt-8">
          <Signature title="Teslim eden" name={site.business.legalName ?? "Kurozen Gear"} />
          <Signature title="Teslim alan" name={sale.name} />
        </div>
      </article>
    </div>
  );
};
