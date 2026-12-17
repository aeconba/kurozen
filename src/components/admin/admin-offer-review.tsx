"use client";

import { ChevronLeft, ChevronRight, FileX } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { neighbors, waitingSince } from "@/lib/admin";
import { mutateDb, useDb } from "@/lib/client-store";
import { addInternalNote, changeOfferStatus, liveTradeListing } from "@/lib/domain";
import { formatDateTime, formatPrice, offerStatusLabel } from "@/lib/labels";
import type { Offer, OfferStatus } from "@/lib/types";
import { parsePrice } from "@/lib/validation";
import { OfferSummary } from "../offers/offer-summary";
import { TradeSummary } from "../offers/trade-summary";
import { offerStatusStyle } from "../offers/offer-status-style";
import { Timeline } from "../offers/timeline";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { OFFER_ORDER_KEY } from "./admin-offers";
import { ContactActions, Kbd, Panel, RelativeTime } from "./admin-ui";
import { PriceData } from "./price-data";
import { PhotoGallery } from "./photo-gallery";
import { AdminPageHeader } from "./admin-shell";
import { useServerMeta } from "@/lib/server-db";

const decisions: Array<{ status: OfferStatus; label: string; help: string }> = [
  {
    status: "teklif-verildi",
    label: "Fiyat teklifi ver",
    help: "Satıcı tutarı görür, teklif sayfasından kabul eder ya da reddeder. Kararı sana e-postayla bildirilir.",
  },
  {
    status: "kabul-edildi",
    label: "Kabul et",
    help: "Fiyatta anlaşıldıysa (ör. telefonda) doğrudan kabul et; satıcı kabul edildiğini ve tutarı görür.",
  },
  {
    status: "bilgi-bekleniyor",
    label: "Bilgi iste",
    help: "Satıcıdan ne istediğini yaz; satıcı teklif sayfasından yanıtlar.",
  },
  {
    status: "reddedildi",
    label: "Reddet",
    help: "İstersen kısa bir neden yaz; satıcı bu mesajı görür.",
  },
  {
    status: "inceleniyor",
    label: "İncelemeye al",
    help: "Teklifi yeniden İnceleniyor durumuna getirir.",
  },
];

/** Ready-made messages per decision. They only fill the box; the admin can edit before sending. */
const templates: Partial<Record<OfferStatus, Array<{ label: string; text: string }>>> = {
  "bilgi-bekleniyor": [
    {
      label: "Ek fotoğraf",
      text: "Parçaların yakından, net fotoğraflarını ekleyebilir misin? Özellikle etiket ve bağlantı noktaları görünsün.",
    },
    {
      label: "Test videosu",
      text: "Sistemin açılışını ve kısa bir oyun/yük testini gösteren bir video paylaşabilir misin?",
    },
    {
      label: "Fatura / garanti",
      text: "Fatura ya da garanti belgesi varsa fotoğrafını ekleyebilir misin?",
    },
    {
      label: "Seri numarası",
      text: "Ekran kartının ve anakartın seri numarası etiketlerinin fotoğrafını ekleyebilir misin?",
    },
  ],
  "teklif-verildi": [
    {
      label: "Görüp test edince kesinleşir",
      text: "Sistemini inceledik. Tutar, cihazı görüp test ettikten sonra kesinleşir. Uygunsa teklif sayfandan kabul edebilirsin.",
    },
  ],
  "kabul-edildi": [
    {
      label: "Teslim için arayacağız",
      text: "Sistemini inceledik, teklifimizi aşağıda görebilirsin. Teslim ve ödeme ayrıntıları için seni arayacağız.",
    },
  ],
  reddedildi: [
    {
      label: "Fiyat uyuşmuyor",
      text: "Beklediğin fiyatla şu an anlaşamıyoruz. Fiyat beklentin değişirse yeni teklif gönderebilirsin.",
    },
    {
      label: "Şu an ilgilenmiyoruz",
      text: "Bu sistemle şu an ilgilenemiyoruz. İlgin için teşekkürler.",
    },
  ],
};

/** Latest SMS sent about this record, so the team knows whether the seller was told. */
const LastSms = ({ record }: { record: string }) => {
  const meta = useServerMeta();
  const last = meta?.notifications.find((item) => item.record === record && item.channel === "sms");
  if (!last) return null;
  const text =
    last.status === "sent" ? "SMS gönderildi" : last.status === "failed" ? "SMS gönderilemedi" : "SMS gönderilmedi (günlük sınır)";
  return (
    <p className={`mt-2 text-xs ${last.status === "sent" ? "text-subtle" : "text-danger"}`}>
      {text} · <span title={formatDateTime(last.at)}>{formatDateTime(last.at)}</span>
    </p>
  );
};

const DecisionForm = ({ offer }: { offer: Offer }) => {
  const toast = useToast();
  const ids = { price: useId() };
  const [status, setStatus] = useState<OfferStatus>(offer.status === "inceleniyor" ? "teklif-verildi" : offer.status);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState(offer.quotedPrice ? offer.quotedPrice.toLocaleString("tr-TR") : "");
  const [errors, setErrors] = useState<{ message?: string; price?: string }>({});

  const expected = parsePrice(offer.fields.expectedPrice);
  const quoted = parsePrice(price);
  const gap = expected && quoted ? Math.round(((quoted - expected) / expected) * 100) : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (status === "bilgi-bekleniyor" && message.trim() === "")
      found.message = "Satıcıdan hangi bilgiyi istediğini yaz.";
    if (status === "teklif-verildi" && !parsePrice(price)) found.price = "Fiyat teklifi için tutarı yaz, örneğin 34.000.";
    else if (status === "kabul-edildi" && price.trim() !== "" && parsePrice(price) === null)
      found.price = "Tutarı rakamla yaz, örneğin 34.000.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      mutateDb((db) =>
        changeOfferStatus(db, offer.id, {
          status,
          message,
          note,
          quotedPrice: status === "kabul-edildi" || status === "teklif-verildi" ? parsePrice(price) : null,
          now: new Date().toISOString(),
        }),
      );
      setMessage("");
      setNote("");
      toast(`Durum güncellendi: ${offerStatusLabel[status]}`);
    } catch (problem) {
      toast(problem instanceof Error ? problem.message : "Güncellenemedi.", "danger");
    }
  };

  const meta = useServerMeta();
  // Mirrors offer_status_sms() on the server: only a changed status, to a verified number.
  const smsNote = !meta?.sms
    ? null
    : status === offer.status || status === "inceleniyor"
      ? null
      : offer.phoneVerified
        ? "Kaydedince satıcıya durum değişikliği SMS ile bildirilir."
        : "Numara doğrulanmadığı için SMS gönderilmez; gerekirse telefonla ulaş.";
  const help = decisions.find((decision) => decision.status === status)?.help;
  const options = templates[status] ?? [];

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5 p-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Yeni durum</legend>
        <div className="grid grid-cols-2 gap-2">
          {decisions.map((decision) => {
            const style = offerStatusStyle[decision.status];
            const selected = status === decision.status;
            return (
              <label
                key={decision.status}
                className={cn(
                  "relative flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                  selected
                    ? "border-fg bg-raised text-fg"
                    : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <input
                  type="radio"
                  name="karar"
                  value={decision.status}
                  checked={selected}
                  onChange={() => {
                    setStatus(decision.status);
                    setErrors({});
                  }}
                  className="sr-only"
                />
                <style.icon className={cn("size-4 shrink-0", style.text)} aria-hidden />
                {decision.label}
              </label>
            );
          })}
        </div>
        {help && <p className="mt-2 text-xs text-subtle">{help}</p>}
      </fieldset>

      {(status === "kabul-edildi" || status === "teklif-verildi") && (
        <Field
          id={ids.price}
          label={status === "teklif-verildi" ? "Teklif ettiğin tutar (₺)" : "Önerilen tutar (₺)"}
          optional={status === "kabul-edildi"}
          error={errors.price}
          hint={`Satıcının beklentisi: ${offer.fields.expectedPrice} ₺`}
        >
          {(props) => (
            <div>
              <input
                {...props}
                inputMode="numeric"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                onBlur={() => {
                  const value = parsePrice(price);
                  if (value) setPrice(value.toLocaleString("tr-TR"));
                }}
                className={inputClass(Boolean(errors.price), "tabular-nums")}
              />
              {gap !== null && (
                <p className={cn("mt-1.5 text-xs font-semibold tabular-nums", gap < 0 ? "text-warn" : "text-ok")}>
                  Beklentinin {gap === 0 ? "aynısı" : `%${Math.abs(gap)} ${gap < 0 ? "altında" : "üstünde"}`}
                </p>
              )}
            </div>
          )}
        </Field>
      )}

      <Field
        label="Satıcıya mesaj"
        optional={status !== "bilgi-bekleniyor"}
        error={errors.message}
        hint="Satıcı bu mesajı teklif sayfasında görür."
      >
        {(props) => (
          <div className="flex flex-col gap-2">
            {options.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hazır mesajlar">
                {options.map((template) => (
                  <button
                    key={template.label}
                    type="button"
                    onClick={() => {
                      setMessage((current) => (current.trim() ? `${current.trim()}\n${template.text}` : template.text));
                      setErrors((current) => ({
                        ...current,
                        message: undefined,
                      }));
                    }}
                    className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-fg hover:text-fg"
                  >
                    + {template.label}
                  </button>
                ))}
              </div>
            )}
            <textarea
              {...props}
              rows={4}
              maxLength={1000}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                if (errors.message) setErrors((current) => ({ ...current, message: undefined }));
              }}
              className={inputClass(Boolean(errors.message), "resize-y")}
            />
          </div>
        )}
      </Field>
      <Field label="Dahili not" optional hint="Yalnızca yönetim panelinde görünür.">
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={inputClass(false, "resize-y")}
          />
        )}
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" size="lg">
          Durumu güncelle
        </Button>
        {smsNote && <p className="text-xs leading-relaxed text-subtle">{smsNote}</p>}
      </div>
    </form>
  );
};

const NoteForm = ({ offer }: { offer: Offer }) => {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (note.trim() === "") {
          setError("Notu yaz.");
          return;
        }
        mutateDb((db) => addInternalNote(db, offer.id, note, new Date().toISOString()));
        setNote("");
        setError(undefined);
        toast("Not eklendi");
      }}
      className="flex flex-col gap-2"
    >
      <Field label="Dahili not ekle" error={error}>
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={1000}
            value={note}
            placeholder="Yalnızca ekip görür"
            onChange={(event) => {
              setNote(event.target.value);
              if (error) setError(undefined);
            }}
            className={inputClass(Boolean(error), "resize-y text-sm")}
          />
        )}
      </Field>
      <Button type="submit" variant="secondary" size="sm" className="self-start">
        Notu kaydet
      </Button>
    </form>
  );
};

const readOrder = (): string[] => {
  try {
    const raw = sessionStorage.getItem(OFFER_ORDER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
};

/** Previous / next offer in the order the list showed them (falls back to newest first), with J / K keys. */
const useOfferPaging = (offers: Offer[] | undefined, id: string) => {
  const router = useRouter();
  const ordered = useMemo(() => {
    if (!offers) return [];
    const saved = readOrder();
    const byId = new Map(offers.map((offer) => [offer.id, offer]));
    const fromList = saved.map((item) => byId.get(item)).filter((offer): offer is Offer => Boolean(offer));
    return fromList.some((offer) => offer.id === id)
      ? fromList
      : [...offers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [offers, id]);
  const paging = neighbors(ordered, id);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      )
        return;
      const destination = event.key === "j" ? paging.next : event.key === "k" ? paging.previous : undefined;
      if (destination) router.push(`/yonetim/teklif/?id=${destination.id}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paging.next, paging.previous, router]);

  return paging;
};

export const AdminOfferReview = () => {
  const db = useDb();
  const id = useSearchParams().get("id") ?? "";
  const paging = useOfferPaging(db?.offers, id);
  if (!db) return <LoadingBlock label="Teklif yükleniyor" />;
  const offer = db.offers.find((item) => item.id === id);
  if (!offer) {
    return (
      <>
        <AdminPageHeader title="Teklif" />
        <EmptyState
          icon={FileX}
          className="bg-canvas"
          title="Teklif bulunamadı"
          action={<ButtonLink href="/yonetim/teklifler/">Tekliflere dön</ButtonLink>}
        >
          Teklif silinmiş ya da bağlantı hatalı olabilir.
        </EmptyState>
      </>
    );
  }

  const expected = parsePrice(offer.fields.expectedPrice);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/yonetim/teklifler/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden />
          Tüm teklifler
        </Link>
        {paging.total > 1 && (
          <div className="flex items-center gap-2 text-xs text-subtle">
            <span className="hidden items-center gap-1 sm:flex" aria-hidden>
              <Kbd>K</Kbd>
              <Kbd>J</Kbd>
            </span>
            <span className="tabular-nums">
              {paging.index + 1} / {paging.total}
            </span>
            <div className="flex rounded-lg border border-line bg-canvas">
              {paging.previous ? (
                <Link
                  href={`/yonetim/teklif/?id=${paging.previous.id}`}
                  aria-label={`Önceki teklif: ${paging.previous.fields.title}`}
                  className="flex size-9 items-center justify-center rounded-l-lg hover:bg-raised"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </Link>
              ) : (
                <IconButton label="Önceki teklif yok" disabled className="size-9 rounded-r-none">
                  <ChevronLeft className="size-4" aria-hidden />
                </IconButton>
              )}
              {paging.next ? (
                <Link
                  href={`/yonetim/teklif/?id=${paging.next.id}`}
                  aria-label={`Sonraki teklif: ${paging.next.fields.title}`}
                  className="flex size-9 items-center justify-center rounded-r-lg border-l border-line hover:bg-raised"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              ) : (
                <IconButton label="Sonraki teklif yok" disabled className="size-9 rounded-l-none border-l border-line">
                  <ChevronRight className="size-4" aria-hidden />
                </IconButton>
              )}
            </div>
          </div>
        )}
      </div>

      <section className="rounded-xl border border-line bg-canvas">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm text-subtle">
              <span className="font-display font-semibold tabular-nums">{offer.number}</span>
              {offer.isSample && <SampleBadge />}
              <OfferStatusBadge status={offer.status} />
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{offer.fields.title}</h1>
            <p className="mt-2 text-sm text-muted">
              Geldi: <span title={formatDateTime(offer.createdAt)}>{formatDateTime(offer.createdAt)}</span>
              {offer.status === "inceleniyor" && (
                <>
                  {" "}
                  · Bekleme: <RelativeTime iso={waitingSince(offer)} mode="waiting" />
                </>
              )}
            </p>
            <div className="mt-4">
              <ContactActions phone={offer.ownerPhone} name="Satıcı" verified={offer.phoneVerified} />
            </div>
            <LastSms record={`offer:${offer.id}`} />
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
            <div className="bg-canvas px-4 py-3">
              <dt className="text-xs text-subtle">Beklenen</dt>
              <dd className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {expected ? formatPrice(expected) : offer.fields.expectedPrice}
              </dd>
            </div>
            <div className="bg-canvas px-4 py-3">
              <dt className="text-xs text-subtle">Önerilen</dt>
              <dd className="mt-0.5 font-display text-lg font-bold tabular-nums">
                {offer.quotedPrice !== null ? formatPrice(offer.quotedPrice) : <span className="text-subtle">—</span>}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-1">
          <Panel title={`Fotoğraflar (${offer.photos.length})`}>
            <div className="p-5">
              <PhotoGallery photos={offer.photos} title={offer.fields.title} />
            </div>
          </Panel>
          {offer.trade && (
            <TradeSummary trade={offer.trade} live={liveTradeListing(db, offer.trade)} quotedPrice={offer.quotedPrice} audience="admin" />
          )}
          <Panel title="Sistem bilgileri">
            <div className="px-5 pb-2">
              <OfferSummary fields={offer.fields} photos={[]} hideHeader />
            </div>
          </Panel>
        </div>
        <div className="self-stretch xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <div className="flex flex-col gap-6 xl:sticky xl:top-20">
            <Panel title="Karar">
              <DecisionForm key={`${offer.id}-${offer.events.length}`} offer={offer} />
            </Panel>
            <PriceData text={`${offer.fields.gpu} ${offer.fields.cpu}`} offerId={offer.id} />
          </div>
        </div>
        <Panel title="Geçmiş ve notlar" className="min-w-0 xl:col-start-1 xl:row-start-2">
          <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <NoteForm offer={offer} />
            <div className="pl-1.5">
              <Timeline events={offer.events} audience="yonetici" />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
};
