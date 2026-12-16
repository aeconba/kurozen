"use client";

import { ArrowLeft, FileX, Monitor } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDb, type Session } from "@/lib/client-store";
import { proposalListings } from "@/lib/domain";
import { serverMode } from "@/lib/api";
import { buildUsageLabels, formatDate, formatPrice } from "@/lib/labels";
import { readMyRecords, rememberBuild } from "@/lib/my-records";
import { refreshServerDb } from "@/lib/server-db";
import { useAccountsEnabled } from "@/lib/server-config";
import type { BuildRequest } from "@/lib/types";
import { TrackingLink } from "../offers/tracking-link";
import { CompatibilityPanel } from "./compatibility-panel";
import { Badge } from "../ui/badge";
import { ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock } from "../ui/states";

/** A key in the link (?k=) is kept in this browser and removed from the address bar, as for offers. */
const useLinkKey = (id: string) => {
  const linkKey = useSearchParams().get("k");
  const [loading, setLoading] = useState(Boolean(serverMode && linkKey && id));
  useEffect(() => {
    if (!serverMode || !linkKey || !id) return;
    rememberBuild(id, linkKey);
    window.history.replaceState(null, "", `${window.location.pathname}?id=${encodeURIComponent(id)}`);
    void refreshServerDb(true).finally(() => setLoading(false));
  }, [id, linkKey]);
  return loading;
};

const Summary = ({ build }: { build: BuildRequest }) => {
  const extras = [build.includeMonitor && "Monitör dahil", build.includePeripherals && "Çevre birimleri dahil"].filter(Boolean).join(" · ");
  const rows: Array<[string, string]> = [
    ["Kullanım", buildUsageLabels[build.usage]],
    ["Oyunlar / programlar", build.apps],
    ["Sihirbazda seçilen parçalar", (build.parts ?? []).map((part) => part.name).join("\n")],
    ["Ek istekler", extras],
    ["Not", build.note],
  ];
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows
        .filter(([, value]) => value.trim() !== "")
        .map(([label, value]) => (
          <div key={label} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
            <dt className="text-subtle">{label}</dt>
            <dd className="whitespace-pre-line">{value}</dd>
          </div>
        ))}
    </dl>
  );
};

/** /hesabim/sistem/?id=: the request, and the proposal once the admin has written it. */
export const BuildView = ({ session }: { session: Session | null }) => {
  const db = useDb();
  const id = useSearchParams().get("id") ?? "";
  const loading = useLinkKey(id);
  const account = useAccountsEnabled() && session !== null;
  if (!db || loading) return <LoadingBlock label="Talep yükleniyor" />;
  // Server build: only requests this browser holds a key for (or the signed-in account's) are loaded.
  const build = db.builds.find((item) => item.id === id && (serverMode || item.phone === session?.phone));
  const ownKey = serverMode && !account && build ? readMyRecords().builds[build.id] : undefined;

  if (!build) {
    return (
      <EmptyState icon={FileX} title="Talep bulunamadı" action={<ButtonLink href="/hesabim/">Hesabıma dön</ButtonLink>}>
        {account
          ? "Bu talep giriş yaptığın hesaba ait değil ya da bağlantı hatalı."
          : serverMode
            ? "Bağlantı hatalı ya da bu talebin anahtarı bu tarayıcıda yok. Talebi gönderdiğinde verilen takip bağlantısıyla aç."
            : "Bu talep bu hesaba ait değil ya da bağlantı hatalı."}
      </EmptyState>
    );
  }

  const listings = proposalListings(db, build);
  return (
    <div className="flex flex-col gap-10">
      <div>
        <Link href="/hesabim/#sistem-taleplerim" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Sistem taleplerim
        </Link>
        <p className="eyebrow mt-6">Bana sistem topla</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">{formatPrice(build.budget)} Bütçeli Sistem</h1>
        <p className="mt-2 text-sm text-subtle">Gönderildi: {formatDate(build.createdAt)}</p>
      </div>
      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="oneri">
          <h2 id="oneri" className="font-display text-xl font-bold">
            Önerimiz
          </h2>
          {build.proposal ? (
            <div className="mt-5 flex flex-col gap-6">
              <p className="whitespace-pre-line text-[15px] leading-relaxed">{build.proposal.text}</p>
              {listings.length > 0 && (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {listings.map((listing) => (
                    <li key={listing.id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
                      <Link href={`/ilan/?id=${encodeURIComponent(listing.id)}`} className="font-display font-bold leading-snug underline-offset-4 hover:underline">
                        {listing.title}
                      </Link>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold tabular-nums">{formatPrice(listing.price)}</span>
                        {listing.status === "satildi" && <Badge tone="neutral">Satıldı</Badge>}
                        {listing.status === "rezerve" && <Badge tone="warn">Rezerve</Badge>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <CompatibilityPanel
                parts={listings.flatMap((listing) => (listing.category ? [{ id: listing.id, title: listing.title, category: listing.category, attributes: listing.attributes }] : []))}
              />
              <p className="text-xs text-subtle">Öneri tarihi: {formatDate(build.proposal.at)}. Sorun olursa bize yaz; birlikte netleştiririz.</p>
            </div>
          ) : (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-dashed border-line-strong p-5 text-sm text-muted">
              <Monitor className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>Önerimizi hazırlıyoruz. Hazır olunca haber vereceğiz.</p>
            </div>
          )}
        </section>
        <section aria-labelledby="talebin" className="flex flex-col gap-5">
          <h2 id="talebin" className="font-display text-xl font-bold">
            Talebin
          </h2>
          <Summary build={build} />
          <p className="text-sm text-muted">
            Eski sistemin ya da parçaların varsa yeni sistemin fiyatından düşebiliriz:{" "}
            <Link href="/teklif-olustur/" className="font-semibold text-fg underline underline-offset-4">
              Eski sistemini teklif et
            </Link>
          </p>
          {ownKey && <TrackingLink id={build.id} secret={ownKey} kind="build" compact />}
        </section>
      </div>
    </div>
  );
};
