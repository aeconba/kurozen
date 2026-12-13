"use client";

import { ArrowRight, ChevronRight, LogOut, Phone, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { setMarketingConsent, useDb, useMarketingConsents, type Session } from "@/lib/client-store";
import { buildsOf, interestsOf, offersOf } from "@/lib/domain";
import { serverMode } from "@/lib/api";
import { formatDate, formatDateTime, formatPrice, offerStatuses, offerStatusLabel } from "@/lib/labels";
import { signOutWithTransition } from "@/lib/sign-out";
import type { Offer, OfferStatus } from "@/lib/types";
import { formatPhoneIntl } from "@/lib/validation";
import { expectedPriceText } from "../offers/offer-summary";
import { OfferProgressBar } from "../offers/offer-progress";
import { offerStatusStyle } from "../offers/offer-status-style";
import { PhotoView } from "../photo";
import { MyPartRequests } from "../requests/my-part-requests";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Checkbox } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";
import { useSmsEnabled } from "@/lib/server-config";
import { EmailPanel } from "./email-panel";
import { MyAlerts } from "./my-alerts";
import { MyInterests } from "./my-interests";
import { MyBuilds } from "../builds/my-builds";

const sections = [
  { href: "#tekliflerim-bolum", label: "Tekliflerim" },
  { href: "#parca-taleplerim", label: "Parça talepleri" },
  { href: "#ilgilerim", label: "İlgilendiğim ilanlar" },
  { href: "#sistem-taleplerim", label: "Sistem taleplerim" },
  { href: "#profil", label: "Profil ve izinler" },
];

/** "Ryzen 5 5600 · RTX 3060 · 16 GB" from the main components the seller filled in. */
const systemSummary = (offer: Offer) =>
  [offer.fields.cpu, offer.fields.gpu, offer.fields.ram]
    .map((value) => value.trim())
    .filter(Boolean)
    .join(" · ");

const OfferCard = ({ offer }: { offer: Offer }) => {
  const style = offerStatusStyle[offer.status];
  const summary = systemSummary(offer);
  return (
    <Link
      href={`/hesabim/teklif/?id=${offer.id}`}
      className={cn(
        "group grid grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-xl border border-l-4 border-line p-4 transition-colors hover:bg-surface sm:grid-cols-[104px_minmax(0,1fr)_auto] sm:items-center sm:gap-5",
        style.accent,
      )}
    >
      <div className="relative self-start overflow-hidden rounded-lg border border-line sm:self-center">
        <PhotoView photo={offer.photos[0]} sizes="aspect-square" alt="" />
      </div>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
          <span className="font-display font-semibold tabular-nums text-muted">{offer.number}</span>
          <span aria-hidden>·</span>
          <span>Gönderildi: {formatDate(offer.createdAt)}</span>
          {offer.isSample && <SampleBadge />}
        </p>
        <p className="mt-1 line-clamp-2 font-display text-base font-bold leading-snug sm:text-lg">{offer.fields.title}</p>
        {summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{summary}</p>}
        <OfferProgressBar offer={offer} className="mt-3 max-w-56" />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 sm:hidden">
          <OfferStatusBadge status={offer.status} />
          <span className="text-sm font-semibold tabular-nums">{expectedPriceText(offer.fields)}</span>
        </div>
      </div>
      <div className="hidden flex-col items-end gap-2 sm:flex">
        <OfferStatusBadge status={offer.status} />
        <span className="font-display text-sm font-bold tabular-nums">{expectedPriceText(offer.fields)}</span>
        <span className="inline-flex items-center gap-1 text-xs text-subtle group-hover:text-fg">
          Ayrıntılar
          <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
};

const StatusFilter = ({
  counts,
  active,
  onChange,
}: {
  counts: Record<OfferStatus, number>;
  active: OfferStatus | null;
  onChange: (status: OfferStatus | null) => void;
}) => (
  <ul aria-label="Duruma göre süz" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {offerStatuses.map((status) => {
      const style = offerStatusStyle[status];
      const pressed = active === status;
      return (
        <li key={status}>
          <button
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(pressed ? null : status)}
            className={cn(
              "flex w-full flex-col items-start gap-3 rounded-xl border p-3.5 text-left transition-colors sm:p-4",
              pressed ? "border-fg bg-surface" : "border-line hover:border-line-strong",
            )}
          >
            <span className={cn("flex size-8 items-center justify-center rounded-full", style.soft, style.text)}>
              <style.icon className="size-4" strokeWidth={2.25} aria-hidden />
            </span>
            <span>
              <span className="block font-display text-2xl font-extrabold leading-none tabular-nums">{counts[status]}</span>
              <span className="mt-1 block text-xs font-semibold text-muted">{offerStatusLabel[status]}</span>
            </span>
          </button>
        </li>
      );
    })}
  </ul>
);

const NoOffers = () => (
  <div className="grid gap-8 rounded-2xl border border-line p-6 sm:p-10 md:grid-cols-[1.2fr_1fr] md:items-center">
    <div>
      <p className="eyebrow">Henüz teklif yok</p>
      <h3 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">Sistemini sat, teklifini buradan izle</h3>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
        Parçalarını ve fotoğraflarını gönder. İnceleme sonucu, sana yazılan notlar ve teklifin durumu bu sayfada görünür.
      </p>
      <ButtonLink href="/sistemini-sat/" size="lg" className="mt-6">
        Sistemini sat
        <ArrowRight className="size-4" aria-hidden />
      </ButtonLink>
    </div>
    <ol className="flex flex-col divide-y divide-line border-y border-line text-sm">
      {["Bileşenleri ve kullanım durumunu yaz", "Fotoğrafları ekle, beklediğin fiyatı belirt", "Durumunu Hesabım'dan takip et"].map(
        (text, index) => (
          <li key={text} className="flex items-center gap-4 py-3.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong font-display text-xs font-bold tabular-nums text-subtle">
              {index + 1}
            </span>
            {text}
          </li>
        ),
      )}
    </ol>
  </div>
);

const ProfilePanel = ({ session }: { session: Session }) => {
  const router = useRouter();
  const sms = useSmsEnabled();
  const toast = useToast();
  const consents = useMarketingConsents();
  const consent = consents?.[session.phone];
  const [leaving, setLeaving] = useState(false);

  return (
    <aside id="profil" aria-labelledby="profil-baslik" className="flex scroll-mt-32 flex-col gap-6 lg:sticky lg:top-24">
      <section className="rounded-2xl border border-line p-5 sm:p-6">
        <h2 id="profil-baslik" className="eyebrow">
          Profil
        </h2>
        <div className="mt-4 flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-inverse text-inverse-fg">
            <Phone className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-subtle">Telefon numaran</p>
            <p className="font-display text-lg font-bold tabular-nums">{formatPhoneIntl(session.phone)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-subtle">Bu cihazda oturum açıldı: {formatDateTime(session.since)}</p>
        <div className="mt-5 flex gap-3 rounded-lg bg-surface p-3.5 text-[13px] leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
          {sms ? (
            <p>
              Numaran SMS ile gelen kodla doğrulandı. Tekliflerin ve parça taleplerin bu numaraya bağlıdır; hangi cihazdan
              giriş yaparsan yap burada görünür. Durum değişikliklerini bu numaraya SMS ile bildiririz.
            </p>
          ) : serverMode ? (
            <p>
              Numaran yalnızca seninle iletişim kurmak için tekliflerine eklenir; doğrulama kodu gönderilmez. Tekliflerin bu
              tarayıcıda saklanan takip anahtarlarıyla görünür. Çıkış yapınca anahtarlar bu tarayıcıdan silinir; kaydettiğin
              takip bağlantıları çalışmaya devam eder.
            </p>
          ) : (
            <p>
              Numaran hesabının kimliğidir. Numara değişikliği, hem eski hem yeni numaraya gönderilen kodlarla güvenli
              doğrulama gerektirir; bu demo sürümde numara değiştirilemez.
            </p>
          )}
        </div>
        <Button
          variant="secondary"
          className="mt-5 w-full"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            void signOutWithTransition((href) => router.push(href), toast);
          }}
        >
          <LogOut className="size-4" aria-hidden />
          Çıkış yap
        </Button>
      </section>

      <EmailPanel />

      {/* The consent is only kept in this browser, so the server build does not offer it until it is stored server-side. */}
      {!serverMode && (
      <section aria-labelledby="izinler" className="rounded-2xl border border-line p-5 sm:p-6">
        <h2 id="izinler" className="eyebrow">
          İzinler
        </h2>
        <div className="mt-4">
          <Checkbox
            checked={Boolean(consent?.granted)}
            onChange={(granted) => {
              setMarketingConsent(session.phone, granted);
              toast(granted ? "Ticari ileti izni verildi" : "Ticari ileti izni geri alındı");
            }}
          >
            Kampanya ve duyurulardan SMS ile haberdar olmak istiyorum.{" "}
            <Link href="/yasal/ticari-ileti/" className="underline underline-offset-2">
              Ticari ileti izni
            </Link>
          </Checkbox>
          <p className="mt-3 pl-8 text-xs text-subtle">
            İsteğe bağlıdır, istediğin zaman buradan geri alabilirsin.
            {consent && ` Son değişiklik: ${formatDateTime(consent.updatedAt)}.`}
          </p>
        </div>
      </section>
      )}
    </aside>
  );
};

export const AccountDashboard = ({ session }: { session: Session }) => {
  const db = useDb();
  const [filter, setFilter] = useState<OfferStatus | null>(null);
  const offers = useMemo(
    () =>
      db
        ? serverMode
          ? [...db.offers].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          : offersOf(db, session.phone)
        : null,
    [db, session.phone],
  );
  const counts = useMemo(() => {
    const result: Record<OfferStatus, number> = { inceleniyor: 0, "bilgi-bekleniyor": 0, "teklif-verildi": 0, "kabul-edildi": 0, reddedildi: 0 };
    offers?.forEach((offer) => (result[offer.status] += 1));
    return result;
  }, [offers]);
  // "İlgilendiğim ilanlar" and "Sistem taleplerim" appear only when there is something in them, and so do their menu links.
  const hasInterests = db ? (serverMode ? db.interests.length > 0 : interestsOf(db, session.phone).length > 0) : false;
  const hasBuilds = db ? (serverMode ? db.builds.length > 0 : buildsOf(db, session.phone).length > 0) : false;
  const menu = sections.filter(
    (section) => (section.href !== "#ilgilerim" || hasInterests) && (section.href !== "#sistem-taleplerim" || hasBuilds),
  );
  const waiting = offers?.filter((offer) => offer.status === "bilgi-bekleniyor") ?? [];
  const priced = offers?.filter((offer) => offer.status === "teklif-verildi") ?? [];
  const visible = offers?.filter((offer) => !filter || offer.status === filter) ?? [];

  return (
    <div className="flex flex-col gap-8">
      <nav
        aria-label="Hesap bölümleri"
        className="sticky top-16 z-30 -mx-4 overflow-x-auto border-b border-line bg-canvas px-4 sm:-mx-6 sm:px-6 lg:hidden"
      >
        <ul className="flex gap-1 py-2">
          {menu.map((section) => (
            <li key={section.href}>
              <a
                href={section.href}
                className="inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold text-muted transition-colors hover:bg-raised hover:text-fg"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div className="flex min-w-0 flex-col gap-14">
          <section id="tekliflerim-bolum" aria-labelledby="tekliflerim" className="scroll-mt-32">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="tekliflerim" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  Tekliflerim
                </h2>
                {offers && offers.length > 0 && (
                  <p className="mt-1 text-sm text-muted">
                    {offers.length} teklif · en yenisi en üstte
                  </p>
                )}
              </div>
              {offers && offers.length > 0 && (
                <ButtonLink href="/sistemini-sat/" size="sm">
                  Sistemini sat
                </ButtonLink>
              )}
            </div>

            {waiting.length > 0 && (
              <Notice tone="warn" title={`${waiting.length} teklifin için senden bilgi bekleniyor`} className="mt-6">
                <ul className="mt-1 flex flex-col gap-1">
                  {waiting.map((offer) => (
                    <li key={offer.id}>
                      <Link href={`/hesabim/teklif/?id=${offer.id}`} className="font-semibold underline underline-offset-2">
                        {offer.number} · {offer.fields.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            {priced.length > 0 && (
              <Notice tone="info" title={`${priced.length} teklifin için fiyat teklifimiz hazır`} className="mt-6">
                <ul className="mt-1 flex flex-col gap-1">
                  {priced.map((offer) => (
                    <li key={offer.id}>
                      <Link href={`/hesabim/teklif/?id=${offer.id}`} className="font-semibold underline underline-offset-2">
                        {offer.number} · {offer.fields.title}
                        {offer.quotedPrice !== null && ` · ${formatPrice(offer.quotedPrice)}`}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Notice>
            )}

            <div className="mt-6 flex flex-col gap-5">
              {offers === null && <LoadingBlock label="Teklifler yükleniyor" />}
              {offers !== null && offers.length === 0 && <NoOffers />}
              {offers !== null && offers.length > 0 && (
                <>
                  <StatusFilter counts={counts} active={filter} onChange={setFilter} />
                  <p role="status" className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                    {filter
                      ? `${offerStatusLabel[filter]}: ${visible.length} teklif`
                      : `Tüm teklifler: ${offers.length}`}
                    {filter && (
                      <button type="button" onClick={() => setFilter(null)} className="font-semibold text-fg underline underline-offset-2">
                        Tümünü göster
                      </button>
                    )}
                  </p>
                  {visible.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center text-sm text-muted">
                      Bu durumda teklifin yok.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {visible.map((offer) => (
                        <li key={offer.id}>
                          <OfferCard offer={offer} />
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </section>

          <MyPartRequests phone={session.phone} />
          <MyInterests phone={session.phone} />
          <MyBuilds phone={session.phone} />
          <MyAlerts phone={session.phone} />
        </div>

        <ProfilePanel session={session} />
      </div>
    </div>
  );
};
