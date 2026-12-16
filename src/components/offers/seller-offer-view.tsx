"use client";

import { ArrowLeft, FileX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { mutateDb, useDb, type Session } from "@/lib/client-store";
import { addSellerReply, decidePriceOffer, liveTradeListing, sellerTimeline } from "@/lib/domain";
import { TradeSummary } from "./trade-summary";
import { closedBySeller } from "@/lib/offer-progress";
import { formatDate, formatPrice } from "@/lib/labels";
import { removePhotos, uploadOfferPhotos } from "@/lib/photos";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { readMyRecords, rememberOffer } from "@/lib/my-records";
import { parsePrice } from "@/lib/validation";
import { keyedOffer, refreshServerDb, updateServerDb } from "@/lib/server-db";
import { useAccountsEnabled } from "@/lib/server-config";
import { TrackingLink } from "./tracking-link";
import type { Offer, Photo } from "@/lib/types";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { OfferProgress } from "./offer-progress";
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
  const account = useAccountsEnabled() && session !== null;

  const sendToServer = async () => {
    // Signed in to an account, the server checks the record's owner instead of a key.
    const key = readMyRecords().offers[offer.id] ?? "";
    if (!key && !account) {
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
      <h2 className="font-display text-lg font-bold">Yanıt Ver</h2>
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

/** Our price offer: the seller accepts it or declines it, with an optional note. */
const PriceOfferPanel = ({ offer, session, message }: { offer: Offer; session: Session | null; message?: string }) => {
  const toast = useToast();
  const account = useAccountsEnabled() && session !== null;
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const decide = async (accept: boolean) => {
    setBusy(true);
    setError(undefined);
    try {
      if (serverMode) {
        const key = readMyRecords().offers[offer.id] ?? "";
        if (!key && !account) throw new Error("Bu teklifin anahtarı bu tarayıcıda yok. Takip bağlantısıyla aç.");
        const result = await apiPost<{ offer: Offer }>("offers/decide", { id: offer.id, key, accept, message: accept ? "" : note });
        const shown = keyedOffer(result.offer, key);
        updateServerDb((db) => ({ ...db, offers: db.offers.map((item) => (item.id === shown.id ? shown : item)) }));
      } else {
        if (!session) return;
        mutateDb((db) => decidePriceOffer(db, offer.id, session.phone, accept, note, new Date().toISOString()));
      }
      setDeclining(false);
      toast(accept ? "Fiyat teklifini kabul ettin" : "Fiyat teklifini reddettin");
    } catch (problem) {
      setError(problem instanceof Error && !(problem instanceof ApiError) ? problem.message : errorText(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="fiyat-teklifi" className="flex flex-col gap-4 rounded-xl border border-line-strong p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="fiyat-teklifi" className="font-display text-lg font-bold">
          Fiyat Teklifimiz
        </h2>
        {offer.quotedPrice !== null && (
          <p className="font-display text-3xl font-bold tabular-nums">{formatPrice(offer.quotedPrice)}</p>
        )}
        <p className="text-sm text-subtle">
          Beklediğin tutar:{" "}
          {parsePrice(offer.fields.expectedPrice) !== null
            ? formatPrice(parsePrice(offer.fields.expectedPrice) ?? 0)
            : offer.fields.expectedPrice}
        </p>
      </div>
      {message && <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{message}</p>}
      <p className="text-[13px] leading-relaxed text-subtle">
        Kabul edersen seninle telefonla iletişime geçip cihazı görmek için buluşuruz. Tutar, cihaz görülüp test edildikten
        sonra kesinleşir; kabul etmek satış zorunluluğu doğurmaz.
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button disabled={busy} onClick={() => void decide(true)}>
          {busy ? "Gönderiliyor…" : "Teklifi kabul et"}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => setDeclining(true)}>
          Reddet
        </Button>
      </div>
      <Dialog open={declining} onClose={() => setDeclining(false)} title="Fiyat teklifini reddet" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          Teklif kapanır. İstersen nedenini ya da düşündüğün tutarı yaz; yeniden değerlendirebiliriz.
        </p>
        <Field label="Notun" optional className="mt-4">
          {(props) => (
            <textarea
              {...props}
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={inputClass(false, "resize-y")}
            />
          )}
        </Field>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setDeclining(false)}>
            Vazgeç
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void decide(false)}>
            Teklifi reddet
          </Button>
        </div>
      </Dialog>
    </section>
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
  const accounts = useAccountsEnabled();
  const account = accounts && session !== null;
  if (!db || loadingLink) return <LoadingBlock label="Teklif yükleniyor" />;
  // In the server build only offers this browser holds a key for are loaded, so the key is the access check.
  const offer = db.offers.find((item) => item.id === id && (serverMode || item.ownerPhone === session?.phone));
  // Signed in, the offer is reachable from any device, so the tracking link is not shown.
  const ownKey = serverMode && !account && offer ? readMyRecords().offers[offer.id] : undefined;

  if (!offer && accounts && !session) {
    const back = `/hesabim/teklif/?id=${encodeURIComponent(id)}`;
    return (
      <EmptyState icon={FileX} title="Teklifini görmek için giriş yap" action={<ButtonLink href={`/giris/?sonra=${encodeURIComponent(back)}`}>Giriş yap</ButtonLink>}>
        Teklifi gönderdiğin hesabın e-postasıyla giriş yap; adresine gelen kodla bir dakikada açılır.
      </EmptyState>
    );
  }

  if (!offer) {
    return (
      <EmptyState icon={FileX} title="Teklif bulunamadı" action={<ButtonLink href="/hesabim/">Tekliflerime dön</ButtonLink>}>
        {account
          ? "Bu teklif giriş yaptığın hesaba ait değil ya da bağlantı hatalı."
          : serverMode
            ? "Bağlantı hatalı ya da bu teklifin anahtarı bu tarayıcıda yok. Teklifi gönderdiğinde verilen takip bağlantısıyla aç."
            : "Bu teklif bu hesaba ait değil ya da bağlantı hatalı."}
      </EmptyState>
    );
  }

  const statusMessage = latestStatusMessage(offer);
  const sellerDecided = closedBySeller(offer);
  // Signed-in sellers get status changes by e-mail at their account address.
  const mailUpdates = account;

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
        <div className="mt-6">
          <OfferProgress offer={offer} mailUpdates={mailUpdates} />
        </div>
      </div>

      {offer.status === "bilgi-bekleniyor" && (
        <Notice tone="warn" title="Senden ek bilgi bekleniyor">
          {statusMessage ?? "Teklifinle ilgili ek bilgiye ihtiyacımız var."}
        </Notice>
      )}
      {offer.status === "teklif-verildi" && <PriceOfferPanel offer={offer} session={session} message={statusMessage} />}
      {offer.status === "kabul-edildi" && (
        <div className="flex flex-col gap-3 rounded-xl bg-ok-soft p-5 text-ok sm:p-6">
          <p className="font-semibold">{sellerDecided ? "Fiyatta anlaştık" : "Teklifin kabul edildi"}</p>
          {offer.quotedPrice !== null && (
            <p className="text-sm">
              {sellerDecided ? "Anlaşılan tutar" : "Kurozen Gear’ın önerdiği tutar"}:{" "}
              <span className="font-display text-2xl font-bold tabular-nums">{formatPrice(offer.quotedPrice)}</span>
            </p>
          )}
          {statusMessage && !sellerDecided && <p className="text-sm leading-relaxed opacity-90">{statusMessage}</p>}
          <p className="text-sm leading-relaxed opacity-90">
            Tutar, cihaz görülüp test edildikten sonra kesinleşir. Teslim için seninle telefonla iletişime geçeceğiz.
          </p>
        </div>
      )}
      {offer.status === "reddedildi" &&
        (sellerDecided ? (
          <Notice tone="info" title="Fiyat teklifimizi reddettin">
            Teklif kapandı. Fikrin değişirse sistemini yeniden gönderebilirsin.
          </Notice>
        ) : (
          <Notice tone="danger" title="Bu teklifle şu an ilerleyemiyoruz">
            {statusMessage}
          </Notice>
        ))}

      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-10">
          {offer.status === "bilgi-bekleniyor" && <ReplyForm offer={offer} session={session} />}
          {ownKey && <TrackingLink id={offer.id} secret={ownKey} />}
          {offer.trade && (
            <TradeSummary
              trade={offer.trade}
              live={offer.tradeListing ?? liveTradeListing(db, offer.trade)}
              quotedPrice={offer.quotedPrice}
              audience="seller"
            />
          )}
          <section aria-labelledby="teklif-bilgileri">
            <h2 id="teklif-bilgileri" className="font-display text-xl font-bold">
              Gönderdiğin Bileşenler ve Fotoğraflar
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
