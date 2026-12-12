"use client";

import { ArrowLeft, FileX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { mutateDb, useDb, type Session } from "@/lib/client-store";
import { addSellerReply, sellerTimeline } from "@/lib/domain";
import { formatDate, formatPrice } from "@/lib/labels";
import { removePhotos, uploadOfferPhotos } from "@/lib/photos";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { readMyRecords, rememberOffer } from "@/lib/my-records";
import { keyedOffer, refreshServerDb, updateServerDb } from "@/lib/server-db";
import { useSmsEnabled } from "@/lib/server-config";
import { TrackingLink } from "./tracking-link";
import type { Offer, Photo } from "@/lib/types";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { OfferSummary } from "./offer-summary";
import { PhotoPicker } from "./photo-picker";
import { Timeline } from "./timeline";

const latestStatusMessage = (offer: Offer) =>
  [...offer.events].reverse().find((event) => event.kind === "durum" && event.status === offer.status)?.message;

const ReplyForm = ({ offer, session }: { offer: Offer; session: Session | null }) => {
  const toast = useToast();
  const [message, setMessage] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const sms = useSmsEnabled();

  const sendToServer = async () => {
    // With SMS sign-in the server checks the verified number instead of a key.
    const key = readMyRecords().offers[offer.id] ?? "";
    if (!key && !sms) {
      setError("Bu teklifin anahtarı bu tarayıcıda yok. Takip bağlantısıyla aç.");
      return;
    }
    setSending(true);
    try {
      const uploaded = await uploadOfferPhotos(photos);
      const result = await apiPost<{ offer: Offer }>("offers/reply", { id: offer.id, key, message, photos: uploaded });
      const shown = keyedOffer(result.offer, key);
      updateServerDb((db) => ({ ...db, offers: db.offers.map((item) => (item.id === shown.id ? shown : item)) }));
      void removePhotos(photos);
      setMessage("");
      setPhotos([]);
      setError(undefined);
      toast("Yanıtın gönderildi, teklifin yeniden incelemede");
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setSending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (message.trim() === "" && photos.length === 0) {
      setError("Bir mesaj yaz ya da fotoğraf ekle.");
      return;
    }
    if (serverMode) {
      void sendToServer();
      return;
    }
    if (!session) return;
    try {
      mutateDb((db) => addSellerReply(db, offer.id, session.phone, message, photos, new Date().toISOString()));
      setMessage("");
      setPhotos([]);
      setError(undefined);
      toast("Yanıtın gönderildi, teklifin yeniden incelemede");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Yanıt gönderilemedi.");
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5 rounded-xl border border-line p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold">Yanıt ver</h2>
      <Field label="Mesajın" error={error}>
        {(props) => (
          <textarea
            {...props}
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              if (error) setError(undefined);
            }}
            className={inputClass(Boolean(error), "resize-y")}
          />
        )}
      </Field>
      <PhotoPicker
        label="Ek fotoğraflar (isteğe bağlı)"
        photos={photos}
        onChange={setPhotos}
        onRemove={(photo) => void removePhotos([photo])}
        altPrefix={offer.fields.title}
        max={Math.max(1, 20 - offer.photos.length)}
      />
      <Button type="submit" className="self-start" disabled={sending}>
        {sending ? "Gönderiliyor…" : "Yanıtı gönder"}
      </Button>
    </form>
  );
};

/** Opening the private link on a new device: keep its key here and load the offer with it. */
const useLinkKey = (id: string) => {
  const linkKey = useSearchParams().get("k");
  const [loadingLink, setLoadingLink] = useState(Boolean(serverMode && linkKey && id));
  useEffect(() => {
    if (!serverMode || !linkKey || !id) return;
    rememberOffer(id, linkKey);
    window.history.replaceState(null, "", `${window.location.pathname}?id=${encodeURIComponent(id)}`);
    void refreshServerDb(true).finally(() => setLoadingLink(false));
  }, [id, linkKey]);
  return loadingLink;
};

export const SellerOfferView = ({ session }: { session: Session | null }) => {
  const db = useDb();
  const id = useSearchParams().get("id") ?? "";
  const loadingLink = useLinkKey(id);
  const sms = useSmsEnabled();
  if (!db || loadingLink) return <LoadingBlock label="Teklif yükleniyor" />;
  // In the server build only offers this browser holds a key for are loaded, so the key is the access check.
  const offer = db.offers.find((item) => item.id === id && (serverMode || item.ownerPhone === session?.phone));
  // With SMS sign-in the offer is reachable from any device, so the tracking link is not shown.
  const ownKey = serverMode && !sms && offer ? readMyRecords().offers[offer.id] : undefined;

  if (!offer && sms && !session) {
    const back = `/hesabim/teklif/?id=${encodeURIComponent(id)}`;
    return (
      <EmptyState icon={FileX} title="Teklifini görmek için giriş yap" action={<ButtonLink href={`/giris/?sonra=${encodeURIComponent(back)}`}>Giriş yap</ButtonLink>}>
        Teklifi gönderdiğin numarayla giriş yap; numarana gelen kodla bir dakikada açılır.
      </EmptyState>
    );
  }

  if (!offer) {
    return (
      <EmptyState icon={FileX} title="Teklif bulunamadı" action={<ButtonLink href="/hesabim/">Tekliflerime dön</ButtonLink>}>
        {sms
          ? "Bu teklif giriş yaptığın numaraya ait değil ya da bağlantı hatalı."
          : serverMode
            ? "Bağlantı hatalı ya da bu teklifin anahtarı bu tarayıcıda yok. Teklifi gönderdiğinde verilen takip bağlantısıyla aç."
            : "Bu teklif bu hesaba ait değil ya da bağlantı hatalı."}
      </EmptyState>
    );
  }

  const statusMessage = latestStatusMessage(offer);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <Link href="/hesabim/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Tekliflerim
        </Link>
        <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
          <div>
            <p className="flex items-center gap-2 font-display text-sm font-semibold tabular-nums text-subtle">
              {offer.number}
              {offer.isSample && <SampleBadge />}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{offer.fields.title}</h1>
            <p className="mt-2 text-sm text-subtle">Gönderildi: {formatDate(offer.createdAt)}</p>
          </div>
          <OfferStatusBadge status={offer.status} />
        </div>
      </div>

      {offer.status === "bilgi-bekleniyor" && (
        <Notice tone="warn" title="Senden ek bilgi bekleniyor">
          {statusMessage ?? "Teklifinle ilgili ek bilgiye ihtiyacımız var."}
        </Notice>
      )}
      {offer.status === "kabul-edildi" && (
        <div className="flex flex-col gap-3 rounded-xl bg-ok-soft p-5 text-ok sm:p-6">
          <p className="font-semibold">Teklifin kabul edildi</p>
          {offer.quotedPrice !== null && (
            <p className="text-sm">
              Kurozen Gear&rsquo;ın önerdiği tutar:{" "}
              <span className="font-display text-2xl font-bold tabular-nums">{formatPrice(offer.quotedPrice)}</span>
            </p>
          )}
          {statusMessage && <p className="text-sm leading-relaxed opacity-90">{statusMessage}</p>}
        </div>
      )}
      {offer.status === "reddedildi" && (
        <Notice tone="danger" title="Bu teklifle şu an ilerleyemiyoruz">
          {statusMessage}
        </Notice>
      )}

      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-10">
          {offer.status === "bilgi-bekleniyor" && <ReplyForm offer={offer} session={session} />}
          {ownKey && <TrackingLink id={offer.id} secret={ownKey} />}
          <section aria-labelledby="teklif-bilgileri">
            <h2 id="teklif-bilgileri" className="font-display text-xl font-bold">
              Gönderdiğin bileşenler ve fotoğraflar
            </h2>
            <div className="mt-5">
              <OfferSummary fields={offer.fields} photos={offer.photos} zoomable />
            </div>
          </section>
        </div>
        <section aria-labelledby="gecmis">
          <h2 id="gecmis" className="font-display text-xl font-bold">
            Geçmiş
          </h2>
          <div className="mt-6 pl-1.5">
            <Timeline events={sellerTimeline(offer)} audience="satici" />
          </div>
        </section>
      </div>
    </div>
  );
};
