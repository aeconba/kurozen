"use client";

import { ArrowLeft, CheckCircle2, Pencil } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { mutateDb, OFFER_DRAFT_KEY, useDb, type Session } from "@/lib/client-store";
import { createOffer, newId } from "@/lib/domain";
import { removePhotos, uploadOfferPhotos } from "@/lib/photos";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { rememberOffer } from "@/lib/my-records";
import { keyedOffer, updateServerDb } from "@/lib/server-db";
import { TrackingLink } from "./tracking-link";
import type { Offer, OfferFields, OfferTrade, Photo } from "@/lib/types";
import { formatPrice } from "@/lib/labels";
import {
  emptyOfferFields,
  maskPhone,
  OFFER_LONG_TEXT_LIMIT,
  OFFER_TEXT_LIMIT,
  parsePrice,
  validateOfferFields,
  type OfferFieldErrors,
} from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Checkbox, Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useTurnstile } from "../ui/turnstile";
import { GoogleReviewLink } from "../google-review-link";
import { emailChoiceError, emailPayload, emailStatusText, type EmailStatus } from "@/lib/email-proof";
import { EmailOptIn, noEmail } from "../email-opt-in";
import { OfferSummary } from "./offer-summary";
import { PhotoPicker } from "./photo-picker";
import { PreValuation } from "./pre-valuation";
import { PhotoGuide } from "./photo-guide";

/** The trade choice is kept with the draft: whether the box is ticked and which listing was picked. */
type TradeChoice = { wanted: boolean; listingId: string };
type Draft = { fields: OfferFields; photos: Photo[]; trade?: TradeChoice };

const noTrade: TradeChoice = { wanted: false, listingId: "" };

const readDraft = (): Draft | null => {
  try {
    const raw = localStorage.getItem(OFFER_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft;
    const trade = parsed.trade && typeof parsed.trade.listingId === "string" ? { wanted: parsed.trade.wanted === true, listingId: parsed.trade.listingId } : noTrade;
    return { fields: { ...emptyOfferFields(), ...parsed.fields }, photos: parsed.photos ?? [], trade };
  } catch {
    return null;
  }
};

const fieldId = (key: keyof OfferFields | "photos") => `teklif-${key}`;

const errorOrder: Array<keyof OfferFieldErrors> = ["title", "cpu", "gpu", "ram", "storage", "usage", "expectedPrice", "photos"];

const formatThousands = (value: string) => {
  const parsed = parsePrice(value);
  return parsed ? parsed.toLocaleString("tr-TR") : value;
};

const Group = ({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) => {
  const headingId = `grup-${id}`;
  return (
    <div role="group" aria-labelledby={headingId} className="grid gap-6 border-t border-line pt-8 lg:grid-cols-[220px_1fr] lg:gap-10">
      <div>
        <h2 id={headingId} className="font-display text-lg font-bold">
          {title}
        </h2>
        {text && <p className="mt-1.5 text-sm text-muted">{text}</p>}
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </div>
  );
};

export const OfferForm = ({ session }: { session: Session }) => {
  const [initialDraft] = useState(readDraft);
  const [fields, setFields] = useState<OfferFields>(initialDraft?.fields ?? emptyOfferFields());
  const [photos, setPhotos] = useState<Photo[]>(initialDraft?.photos ?? []);
  const [tradeChoice, setTradeChoice] = useState<TradeChoice>(initialDraft?.trade ?? noTrade);
  const db = useDb();
  /** Only listings on sale can be asked for in exchange. */
  const tradeListings = (db?.listings ?? []).filter((listing) => listing.status === "yayinda");
  const tradeListing = tradeChoice.wanted ? tradeListings.find((listing) => listing.id === tradeChoice.listingId) : undefined;
  const trade: OfferTrade | null = tradeListing ? { listingId: tradeListing.id, listingTitle: tradeListing.title, listingPrice: tradeListing.price } : null;
  const tradeError = tradeChoice.wanted && !tradeListing ? "Takas için bir ilan seç." : undefined;
  // "Takasla yükselt" on a listing opens /teklif-olustur/?takas=<id>: that listing is picked once it is known to be
  // on sale. An unknown or sold one is ignored.
  const askedTrade = useSearchParams().get("takas");
  const askedListing = askedTrade ? tradeListings.find((listing) => listing.id === askedTrade) : undefined;
  const askedId = askedListing?.id;
  useEffect(() => {
    if (askedId) setTradeChoice({ wanted: true, listingId: askedId });
  }, [askedId]);
  const [restored, setRestored] = useState(Boolean(initialDraft && (initialDraft.fields.title || initialDraft.photos.length)));
  const [touched, setTouched] = useState<Partial<Record<keyof OfferFieldErrors, boolean>>>({});
  const [attempted, setAttempted] = useState(false);
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [created, setCreated] = useState<Offer | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [email, setEmail] = useState(noEmail);
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [emailAttempted, setEmailAttempted] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const captcha = useTurnstile();
  const [confirmClear, setConfirmClear] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const errors = validateOfferFields(fields, photos.length);
  const visibleError = (key: keyof OfferFieldErrors) => (attempted || touched[key] ? errors[key] : undefined);
  const errorList = errorOrder.filter((key) => errors[key]);
  const summaryItems = [
    ...errorList.map((key) => ({ href: `#${fieldId(key as keyof OfferFields)}`, text: errors[key] })),
    ...(tradeError ? [{ href: "#teklif-takas", text: tradeError }] : []),
  ];

  useEffect(() => {
    if (step === "done") return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(OFFER_DRAFT_KEY, JSON.stringify({ fields, photos, trade: tradeChoice }));
      } catch {
        // Draft saving is best effort.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [fields, photos, tradeChoice, step]);

  const set = <K extends keyof OfferFields>(key: K, value: OfferFields[K]) => setFields((current) => ({ ...current, [key]: value }));
  const touch = (key: keyof OfferFieldErrors) => setTouched((current) => ({ ...current, [key]: true }));

  const text = (key: keyof OfferFields, label: string, options: { hint?: string; optional?: boolean; placeholder?: string } = {}) => (
    <Field id={fieldId(key)} label={label} hint={options.hint} optional={options.optional} error={visibleError(key as keyof OfferFieldErrors)}>
      {(props) => (
        <input
          {...props}
          maxLength={OFFER_TEXT_LIMIT}
          placeholder={options.placeholder}
          value={String(fields[key])}
          onChange={(event) => set(key, event.target.value as never)}
          onBlur={() => touch(key as keyof OfferFieldErrors)}
          className={inputClass(Boolean(visibleError(key as keyof OfferFieldErrors)))}
        />
      )}
    </Field>
  );

  const area = (key: keyof OfferFields, label: string, options: { hint?: string; optional?: boolean; rows?: number } = {}) => (
    <Field id={fieldId(key)} label={label} hint={options.hint} optional={options.optional} error={visibleError(key as keyof OfferFieldErrors)}>
      {(props) => (
        <textarea
          {...props}
          rows={options.rows ?? 3}
          maxLength={OFFER_LONG_TEXT_LIMIT}
          value={String(fields[key])}
          onChange={(event) => set(key, event.target.value as never)}
          onBlur={() => touch(key as keyof OfferFieldErrors)}
          className={inputClass(Boolean(visibleError(key as keyof OfferFieldErrors)), "resize-y")}
        />
      )}
    </Field>
  );

  const goToReview = (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (summaryItems.length > 0) {
      window.requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setStep("review");
    window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start" }));
  };

  const sendToServer = async () => {
    setEmailAttempted(true);
    if (emailChoiceError(email)) return;
    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const turnstile = await captcha.token();
      const uploaded = await uploadOfferPhotos(photos);
      const extra = emailPayload(email);
      const { offer, key, email: emailResult } = await apiPost<{ offer: Offer; key: string; email?: { status: EmailStatus } }>("offers/create", {
        turnstile,
        phone: session.phone,
        fields: { ...fields, expectedPrice: formatThousands(fields.expectedPrice) },
        photos: uploaded,
        ...(trade ? { trade: { listingId: trade.listingId } } : {}),
        ...extra,
      });
      setEmailNote(emailStatusText(emailResult?.status ?? "none", extra.email ?? ""));
      rememberOffer(offer.id, key);
      const shown = keyedOffer(offer, key);
      updateServerDb((db) => ({ ...db, offers: [shown, ...db.offers.filter((item) => item.id !== offer.id)] }));
      void removePhotos(photos);
      localStorage.removeItem(OFFER_DRAFT_KEY);
      setCreated(shown);
      setCreatedKey(key);
      setStep("done");
      window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start" }));
    } catch (error) {
      setSubmitError(errorText(error));
    } finally {
      captcha.reset();
      setSubmitting(false);
    }
  };

  const send = () => {
    if (serverMode) {
      void sendToServer();
      return;
    }
    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const holder: { offer?: Offer } = {};
      mutateDb((db) => {
        const result = createOffer(db, {
          id: newId("teklif"),
          ownerPhone: session.phone,
          fields: { ...fields, expectedPrice: formatThousands(fields.expectedPrice) },
          photos,
          now: new Date().toISOString(),
          ...(trade ? { trade } : {}),
        });
        holder.offer = result.offer;
        return result.db;
      });
      localStorage.removeItem(OFFER_DRAFT_KEY);
      setCreated(holder.offer ?? null);
      setStep("done");
      window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start" }));
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Teklif gönderilemedi. Tekrar dene.");
    } finally {
      setSubmitting(false);
    }
  };

  const clearDraft = () => {
    void removePhotos(photos);
    setFields(emptyOfferFields());
    setPhotos([]);
    setTradeChoice(noTrade);
    setTouched({});
    setAttempted(false);
    setRestored(false);
    localStorage.removeItem(OFFER_DRAFT_KEY);
    setConfirmClear(false);
  };

  const startNew = () => {
    setFields(emptyOfferFields());
    setPhotos([]);
    setTradeChoice(noTrade);
    setTouched({});
    setAttempted(false);
    setRestored(false);
    setCreated(null);
    setEmailNote(null);
    setEmailAttempted(false);
    setStep("form");
  };

  if (step === "done" && created) {
    return (
      <div ref={topRef} className="scroll-mt-24 flex flex-col items-start gap-6 rounded-2xl border border-line p-6 sm:p-10" role="status">
        <CheckCircle2 className="size-10 text-ok" strokeWidth={1.75} aria-hidden />
        <div>
          <h2 className="font-display text-2xl font-bold sm:text-3xl">Teklifin alındı</h2>
          <p className="mt-2 text-muted">
            Teklif numaran <span className="font-display font-bold text-fg tabular-nums">{created.number}</span>. Bilgilerini
            inceleyeceğiz; durumu Hesabım sayfasında güncellenecek.
          </p>
          {emailNote && <p className="mt-2 text-sm leading-relaxed text-fg">{emailNote}</p>}
        </div>
        {serverMode ? (
          <Notice tone="ok" title="Durum değişince e-postayla haber vereceğiz">
            Teklifini istediğin cihazdan {session.email} adresiyle giriş yaparak görebilirsin.
          </Notice>
        ) : serverMode && createdKey ? (
          <TrackingLink id={created.id} secret={createdKey} />
        ) : (
          <Notice tone="warn" title="Demo sürüm">
            Teklif yalnızca bu tarayıcıda saklandı. Akışı denemek için demo yönetim panelinden durumunu değiştirebilirsin.
          </Notice>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={`/hesabim/teklif/?id=${created.id}`}>Teklifi görüntüle</ButtonLink>
          <ButtonLink href="/hesabim/" variant="secondary">
            Tüm tekliflerim
          </ButtonLink>
          <Button variant="ghost" onClick={startNew}>
            Yeni teklif oluştur
          </Button>
        </div>
        <GoogleReviewLink lead="Daha önce bizimle alışveriş yaptıysan deneyimini paylaşabilirsin:" />
      </div>
    );
  }

  if (step === "review") {
    return (
      <div ref={topRef} className="scroll-mt-24 flex flex-col gap-8">
        <div>
          <p className="eyebrow">Son adım</p>
          <h2 className="mt-2 font-display text-2xl font-bold">Bilgilerini kontrol et</h2>
          <p className="mt-2 text-sm text-muted">Göndermeden önce bilgilerinin doğru olduğundan emin ol.</p>
        </div>
        <div className="rounded-2xl border border-line p-5 sm:p-8">
          <OfferSummary fields={{ ...fields, expectedPrice: formatThousands(fields.expectedPrice) }} photos={photos} trade={trade ?? undefined} />
        </div>
        <p className="text-[13px] leading-relaxed text-subtle">
          Teklif formu bir satış sözleşmesi değildir; bilgilerin incelenmek üzere gönderilir. Kişisel verilerin{" "}
          <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            KVKK aydınlatma metnine
          </Link>{" "}
          uygun işlenir.
        </p>
        <EmailOptIn value={email} onChange={setEmail} attempted={emailAttempted} />
        {captcha.widget}
        {submitError && (
          <Notice tone="danger" live>
            {submitError}
          </Notice>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button variant="secondary" onClick={() => setStep("form")}>
            <Pencil className="size-4" aria-hidden />
            Düzenle
          </Button>
          <Button size="lg" onClick={send} disabled={submitting}>
            {submitting ? "Gönderiliyor…" : "Teklifi gönder"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
    <div ref={topRef} className="scroll-mt-24" />
    <form noValidate onSubmit={goToReview} className="flex flex-col gap-10 [&>[role=group]:first-of-type]:border-t-0 [&>[role=group]:first-of-type]:pt-0">
      {restored && (
        <Notice tone="info" title="Kaldığın yerden devam ediyorsun">
          Bu tarayıcıda kaydedilmiş taslağın geri yüklendi.{" "}
          <button type="button" onClick={() => setConfirmClear(true)} className="font-semibold underline underline-offset-2">
            Taslağı sil
          </button>
        </Notice>
      )}

      {askedListing && tradeListing?.id === askedListing.id && (
        <Notice tone="info" title={`${askedListing.title} ilanıyla takas`}>
          Sistemini ya da parçanı anlat, fotoğrafları ekle. Fiyat teklifimizden sonra aradaki farkı görürsün; takas
          seçimini en alttaki &ldquo;Takas&rdquo; bölümünden değiştirebilirsin.
        </Notice>
      )}

      {attempted && summaryItems.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-xl border border-danger bg-danger-soft p-5 text-danger outline-none">
          <p className="font-semibold">Göndermeden önce {summaryItems.length} alanı düzelt:</p>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
            {summaryItems.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="underline underline-offset-2">
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Group id="sistem" title="Sistem" text="Teklifini listede tanıyabileceğin kısa bir ad.">
        {text("title", "Sistem adı veya kısa başlık", { placeholder: "Örn. Ryzen 5 + RTX 3060 oyun sistemi" })}
      </Group>

      <Group id="bilesenler" title="Bileşenler" text="Modelleri bildiğin kadar ayrıntılı yaz.">
        <div className="grid gap-5 sm:grid-cols-2">
          {text("cpu", "İşlemci", { placeholder: "Örn. AMD Ryzen 5 5600" })}
          {text("gpu", "Ekran kartı", { placeholder: "Örn. RTX 3060 12 GB" })}
          {text("ram", "RAM", { placeholder: "Örn. 16 GB (2×8) DDR4 3200" })}
          {text("storage", "Depolama", { placeholder: "Örn. 1 TB NVMe SSD" })}
          {text("motherboard", "Anakart", { optional: true })}
          {text("psu", "Güç kaynağı", { optional: true, placeholder: "Örn. 650 W 80+ Bronze" })}
        </div>
        {area("caseAndOther", "Kasa ve diğer bileşenler", { optional: true, rows: 2, hint: "Kasa modeli, fanlar, soğutucu, Wi-Fi kartı gibi." })}
      </Group>

      <Group id="durum" title="Durum" text="Açık ve dürüst bilgi, incelemeyi hızlandırır.">
        {area("usage", "Kullanım durumu", { hint: "Ne kadar süre, nasıl kullanıldı? Örn. iki yıl, ağırlıklı oyun." })}
        {area("knownIssues", "Bilinen arızalar", { optional: true, hint: "Yoksa boş bırakabilirsin." })}
        <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <p className="text-sm font-medium">Kutu ve fatura</p>
          <Checkbox checked={fields.hasBox} onChange={(checked) => set("hasBox", checked)}>
            Bileşenlerin kutuları var
          </Checkbox>
          <Checkbox checked={fields.hasInvoice} onChange={(checked) => set("hasInvoice", checked)}>
            Faturası var
          </Checkbox>
        </div>
        {text("accessories", "Aksesuarlar", { optional: true, placeholder: "Örn. ekran kartı kutusu, ek kablolar" })}
      </Group>

      <Group id="fiyat" title="Fiyat ve açıklama">
        <PreValuation gpu={fields.gpu} />
        <Field
          id={fieldId("expectedPrice")}
          label="Beklediğin fiyat"
          hint="Türk lirası, yalnızca rakam."
          error={visibleError("expectedPrice")}
        >
          {(props) => (
            <div className="relative max-w-xs">
              <input
                {...props}
                inputMode="numeric"
                placeholder="25.000"
                value={fields.expectedPrice}
                onChange={(event) => set("expectedPrice", event.target.value)}
                onBlur={() => {
                  touch("expectedPrice");
                  set("expectedPrice", formatThousands(fields.expectedPrice));
                }}
                className={inputClass(Boolean(visibleError("expectedPrice")), "pr-10 font-display text-lg tabular-nums")}
              />
              <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-subtle">
                ₺
              </span>
            </div>
          )}
        </Field>
        {area("description", "Açıklama", { optional: true, rows: 4, hint: "Eklemek istediğin başka bir şey varsa." })}
      </Group>

      <Group id="takas" title="Takas" text="Sistemini bir ilanımızla değiştirmek istersen seç; farkı fiyat teklifimizden sonra görürsün.">
        <Checkbox checked={tradeChoice.wanted} onChange={(checked) => setTradeChoice((current) => ({ ...current, wanted: checked }))}>
          Bir ilanla takas etmek istiyorum
        </Checkbox>
        {tradeChoice.wanted && (
          <Field id="teklif-takas" label="Takas istediğin ilan" error={attempted ? tradeError : undefined}>
            {(props) => (
              <select
                {...props}
                value={tradeListing?.id ?? ""}
                onChange={(event) => setTradeChoice({ wanted: true, listingId: event.target.value })}
                className={inputClass(Boolean(attempted && tradeError), "h-11 py-0")}
              >
                <option value="">İlan seç</option>
                {tradeListings.map((listing) => (
                  <option key={listing.id} value={listing.id}>
                    {listing.title} · {formatPrice(listing.price)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </Group>

      <Group id="fotograflar" title="Fotoğraflar" text="Önden, yandan, içeriden ve etiketlerden net fotoğraflar ekle.">
        <PhotoGuide />
        <div id={fieldId("photos")} tabIndex={-1} className="outline-none">
          <PhotoPicker
            photos={photos}
            onChange={(next) => {
              setPhotos(next);
              touch("photos");
            }}
            onRemove={(photo) => void removePhotos([photo])}
            altPrefix={fields.title || "Sistem"}
            error={visibleError("photos")}
          />
        </div>
      </Group>

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/hesabim/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Hesabıma dön
        </Link>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <p className="self-center text-xs text-subtle">Taslağın bu tarayıcıda otomatik kaydedilir.</p>
          <Button type="submit" size="lg">
            Özeti gör
          </Button>
        </div>
      </div>
    </form>

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title="Taslağı sil" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          Girdiğin bilgiler ve eklediğin {photos.length} fotoğraf bu tarayıcıdan silinecek. Bu işlem geri alınamaz.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmClear(false)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={clearDraft}>
            Taslağı sil
          </Button>
        </div>
      </Dialog>
    </>
  );
};
