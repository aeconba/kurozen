"use client";

import { ArrowLeft, FileX, Phone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { addInternalNote, changeOfferStatus } from "@/lib/domain";
import { formatDateTime, formatPrice, offerStatusLabel } from "@/lib/labels";
import type { Offer, OfferStatus } from "@/lib/types";
import { formatTrPhone, parsePrice, phoneHref } from "@/lib/validation";
import { OfferSummary } from "../offers/offer-summary";
import { Timeline } from "../offers/timeline";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { PhotoGallery } from "./photo-gallery";

const decisions: Array<{ status: OfferStatus; label: string; help: string }> = [
  { status: "kabul-edildi", label: "Kabul et", help: "Satıcı teklifinin kabul edildiğini ve önerilen tutarı görür." },
  { status: "bilgi-bekleniyor", label: "Bilgi iste", help: "Satıcıdan ne istediğini yaz; satıcı teklif sayfasından yanıtlar." },
  { status: "reddedildi", label: "Reddet", help: "İstersen kısa bir neden yaz; satıcı bu mesajı görür." },
  { status: "inceleniyor", label: "İncelemeye al", help: "Teklifi yeniden İnceleniyor durumuna getirir." },
];

const DecisionForm = ({ offer }: { offer: Offer }) => {
  const toast = useToast();
  const ids = { price: useId() };
  const [status, setStatus] = useState<OfferStatus>(offer.status === "inceleniyor" ? "kabul-edildi" : offer.status);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [price, setPrice] = useState(offer.quotedPrice ? offer.quotedPrice.toLocaleString("tr-TR") : "");
  const [errors, setErrors] = useState<{ message?: string; price?: string }>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (status === "bilgi-bekleniyor" && message.trim() === "") found.message = "Satıcıdan hangi bilgiyi istediğini yaz.";
    if (status === "kabul-edildi" && price.trim() !== "" && parsePrice(price) === null) found.price = "Tutarı rakamla yaz, örneğin 34.000.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      mutateDb((db) =>
        changeOfferStatus(db, offer.id, {
          status,
          message,
          note,
          quotedPrice: status === "kabul-edildi" ? parsePrice(price) : null,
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

  const help = decisions.find((decision) => decision.status === status)?.help;

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5 rounded-xl border border-line p-5">
      <h2 className="font-display text-lg font-bold">Karar</h2>
      <fieldset>
        <legend className="sr-only">Yeni durum</legend>
        <div className="grid grid-cols-2 gap-2">
          {decisions.map((decision) => (
            <label
              key={decision.status}
              className={cn(
                "relative flex cursor-pointer items-center justify-center rounded-md border px-3 py-2.5 text-center text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                status === decision.status ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
              )}
            >
              <input
                type="radio"
                name="karar"
                value={decision.status}
                checked={status === decision.status}
                onChange={() => {
                  setStatus(decision.status);
                  setErrors({});
                }}
                className="sr-only"
              />
              {decision.label}
            </label>
          ))}
        </div>
        {help && <p className="mt-2 text-xs text-subtle">{help}</p>}
      </fieldset>

      {status === "kabul-edildi" && (
        <Field id={ids.price} label="Önerilen tutar (₺)" optional error={errors.price} hint={`Satıcının beklentisi: ${offer.fields.expectedPrice} ₺`}>
          {(props) => (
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
          <textarea
            {...props}
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              if (errors.message) setErrors((current) => ({ ...current, message: undefined }));
            }}
            className={inputClass(Boolean(errors.message), "resize-y")}
          />
        )}
      </Field>
      <Field label="Dahili not" optional hint="Yalnızca yönetim panelinde görünür.">
        {(props) => (
          <textarea {...props} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className={inputClass(false, "resize-y")} />
        )}
      </Field>
      <Button type="submit">Durumu güncelle</Button>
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
      className="flex flex-col gap-3"
    >
      <Field label="Dahili not ekle" error={error}>
        {(props) => (
          <textarea
            {...props}
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (error) setError(undefined);
            }}
            className={inputClass(Boolean(error), "resize-y")}
          />
        )}
      </Field>
      <Button type="submit" variant="secondary" size="sm" className="self-start">
        Notu kaydet
      </Button>
    </form>
  );
};

export const AdminOfferReview = () => {
  const db = useDb();
  const id = useSearchParams().get("id") ?? "";
  if (!db) return <LoadingBlock label="Teklif yükleniyor" />;
  const offer = db.offers.find((item) => item.id === id);
  if (!offer) {
    return (
      <EmptyState icon={FileX} title="Teklif bulunamadı" action={<ButtonLink href="/yonetim/teklifler/">Tekliflere dön</ButtonLink>}>
        Teklif silinmiş ya da bağlantı hatalı olabilir.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/yonetim/teklifler/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Teklifler
        </Link>
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="flex items-center gap-2 font-display text-sm font-semibold tabular-nums text-subtle">
              {offer.number}
              {offer.isSample && <SampleBadge />}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold sm:text-3xl">{offer.fields.title}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <a href={phoneHref(offer.ownerPhone)} className="inline-flex items-center gap-1.5 tabular-nums hover:text-fg">
                <Phone className="size-4" aria-hidden />
                {formatTrPhone(offer.ownerPhone)}
              </a>
              <span>Gönderildi: {formatDateTime(offer.createdAt)}</span>
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <OfferStatusBadge status={offer.status} />
            {offer.quotedPrice !== null && <p className="text-sm text-muted">Önerilen: {formatPrice(offer.quotedPrice)}</p>}
          </div>
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-10">
          <section aria-labelledby="fotograflar">
            <h2 id="fotograflar" className="font-display text-lg font-bold">
              Fotoğraflar ({offer.photos.length})
            </h2>
            <div className="mt-4">
              <PhotoGallery photos={offer.photos} title={offer.fields.title} />
            </div>
          </section>
          <section aria-labelledby="detaylar">
            <h2 id="detaylar" className="font-display text-lg font-bold">
              Sistem bilgileri
            </h2>
            <div className="mt-4">
              <OfferSummary fields={offer.fields} photos={[]} />
            </div>
          </section>
        </div>
        <div className="flex flex-col gap-8">
          <DecisionForm key={`${offer.id}-${offer.events.length}`} offer={offer} />
          <section aria-labelledby="gecmis" className="flex flex-col gap-6">
            <h2 id="gecmis" className="font-display text-lg font-bold">
              Geçmiş ve notlar
            </h2>
            <NoteForm offer={offer} />
            <div className="pl-1.5">
              <Timeline events={offer.events} audience="yonetici" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
