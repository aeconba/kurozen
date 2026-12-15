"use client";

import { CheckCircle2, FileText, MessageSquareText, ShieldAlert, ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { issueOpen, issueStatusLabel, warrantyLeft, type Issue, type Purchase } from "@/lib/aftersale";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { useDb } from "@/lib/client-store";
import { hasReport } from "@/lib/inspection";
import { formatDate, formatDateTime, formatPrice } from "@/lib/labels";
import { removePhotos, uploadOfferPhotos } from "@/lib/photos";
import { updateServerPurchase, useServerPurchases } from "@/lib/server-db";
import type { Photo } from "@/lib/types";
import { PhotoPicker } from "../offers/photo-picker";
import { PhotoView } from "../photo";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";

const ISSUE_MAX_PHOTOS = 4;

const day = (value: string) => formatDate(`${value}T12:00:00`);

const WarrantyLine = ({ purchase }: { purchase: Purchase }) => {
  const left = warrantyLeft(purchase.warrantyUntil);
  if (!purchase.warrantyUntil) return <p className="text-sm text-muted">Garantisiz satış (olduğu gibi).</p>;
  if (left === null) return <p className="text-sm text-muted">Kurozen garantisi {day(purchase.warrantyUntil)} tarihinde bitti.</p>;
  return (
    <p className="flex items-center gap-1.5 text-sm">
      <ShieldCheck className="size-4 shrink-0 text-ok" aria-hidden />
      <span>
        Kurozen garantisi: <strong>{left === 0 ? "bugün son gün" : `${left} gün kaldı`}</strong>
        <span className="text-muted"> · son gün {day(purchase.warrantyUntil)}</span>
      </span>
    </p>
  );
};

const IssueView = ({ issue }: { issue: Issue }) => (
  <div className="flex flex-col gap-2 rounded-lg border border-line px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold">Garanti talebi</p>
      <Badge tone={issue.status === "cozuldu" ? "ok" : issueOpen(issue.status) ? "warn" : "outline"}>{issueStatusLabel[issue.status]}</Badge>
    </div>
    <p className="whitespace-pre-line text-sm text-muted">{issue.text}</p>
    {issue.photos.length > 0 && (
      <ul className="grid grid-cols-4 gap-2">
        {issue.photos.map((photo) => (
          <li key={photo.kind === "url" ? photo.src : photo.id} className="overflow-hidden rounded-md border border-line">
            <PhotoView photo={photo} alt={photo.alt || "Talep fotoğrafı"} />
          </li>
        ))}
      </ul>
    )}
    {issue.reply && (
      <p className="rounded-md bg-surface px-3 py-2 text-sm">
        <span className="font-semibold">Kurozen: </span>
        {issue.reply}
      </p>
    )}
    <p className="text-xs text-subtle">Son güncelleme {formatDateTime(issue.updatedAt)}</p>
  </div>
);

const IssueDialog = ({ purchase, open, onClose }: { purchase: Purchase; open: boolean; onClose: () => void }) => {
  const toast = useToast();
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    if (text.trim().length < 10) {
      setError("Sorunu biraz daha ayrıntılı anlat (en az 10 karakter).");
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      const uploaded = await uploadOfferPhotos(photos);
      const { issue } = await apiPost<{ issue: Issue }>("customer/issue", { saleId: purchase.id, text, photos: uploaded });
      updateServerPurchase(purchase.id, (current) => ({ ...current, issues: [issue, ...current.issues] }));
      void removePhotos(photos);
      setText("");
      setPhotos([]);
      onClose();
      toast("Talebin alındı, e-postana da bilgi gönderdik");
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Sorun bildir"
      description={`${purchase.listingTitle} · ${purchase.number}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={() => void send()} disabled={sending}>
            {sending ? "Gönderiliyor…" : "Talebi gönder"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm leading-relaxed text-muted">
          Ne zaman, nasıl olduğunu yaz; varsa ekran ya da hata fotoğrafı ekle. Ürünü birlikte inceleyip onarım, değişim
          ya da ayıplı üründe geri alım için seninle iletişime geçeriz. Ayrıntılar{" "}
          <Link href="/garanti/" className="font-semibold text-fg underline underline-offset-2">
            garanti sayfasında
          </Link>
          .
        </p>
        <Field label="Sorunu anlat">
          {(props) => (
            <textarea {...props} rows={5} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} className={inputClass(false)} />
          )}
        </Field>
        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          onRemove={() => undefined}
          altPrefix="Garanti talebi"
          label="Fotoğraflar (isteğe bağlı)"
          max={ISSUE_MAX_PHOTOS}
          cover={false}
        />
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Dialog>
  );
};

const ReviewDialog = ({ purchase, open, onClose }: { purchase: Purchase; open: boolean; onClose: () => void }) => {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const send = () => {
    if (rating < 1) return setError("Puanını seç.");
    if (text.trim().length < 10) return setError("Yorumun en az 10 karakter olmalı.");
    setSending(true);
    setError(undefined);
    apiPost<{ review: NonNullable<Purchase["review"]> }>("customer/review", { saleId: purchase.id, rating, text })
      .then(({ review }) => {
        updateServerPurchase(purchase.id, (current) => ({ ...current, review }));
        onClose();
        toast("Yorumun alındı, onaydan sonra sitede görünecek");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setSending(false));
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Yorum yaz"
      description={purchase.listingTitle}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={send} disabled={sending}>
            {sending ? "Gönderiliyor…" : "Yorumu gönder"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset>
          <legend className="text-sm font-medium">Puanın</legend>
          <div className="mt-2 flex gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <label key={value} className="relative cursor-pointer rounded-md p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg">
                <input
                  type="radio"
                  name="puan"
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                  aria-label={`${value} yıldız`}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <Star aria-hidden className={cn("size-8 transition-colors", value <= rating ? "fill-current text-fg" : "text-line-strong")} />
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Yorumun" hint="Adın sitede kısaltılarak görünür (örn. Ayşe K.). Yorumun onaydan sonra yayımlanır ve sonradan değiştirilemez.">
          {(props) => (
            <textarea {...props} rows={4} maxLength={600} value={text} onChange={(event) => setText(event.target.value)} className={inputClass(false)} />
          )}
        </Field>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Dialog>
  );
};

const reviewStatusText = {
  bekliyor: "Onay bekliyor: incelendikten sonra sitede görünecek.",
  yayinda: "Sitede yayında. Teşekkürler!",
  gizli: "Sitede gösterilmiyor.",
} as const;

const PurchaseCard = ({ purchase }: { purchase: Purchase }) => {
  const db = useDb();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [dialog, setDialog] = useState<"issue" | "review" | null>(null);
  const listing = db?.listings.find((item) => item.id === purchase.listingId);
  const left = warrantyLeft(purchase.warrantyUntil);
  const openIssue = purchase.issues.some((issue) => issueOpen(issue.status));
  const card = useRef<HTMLElement>(null);

  // "Ürünü yorumla" in the thank-you mail links here with ?yorum=<sale id>: the review form opens at once.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("yorum") !== purchase.id) return;
    url.searchParams.delete("yorum");
    window.history.replaceState(window.history.state, "", url);
    card.current?.scrollIntoView({ block: "start" });
    if (!purchase.review) setDialog("review");
  }, [purchase.id, purchase.review]);

  const confirm = () => {
    setConfirming(true);
    setError(undefined);
    apiPost<{ purchase: Omit<Purchase, "issues" | "review"> }>("customer/sale/confirm", { id: purchase.id })
      .then(({ purchase: saved }) => {
        updateServerPurchase(purchase.id, (current) => ({ ...current, ...saved }));
        toast("Teslimi onayladın");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setConfirming(false));
  };

  return (
    <article ref={card} className="flex scroll-mt-32 flex-col gap-4 rounded-xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs text-subtle">{purchase.number}</p>
          {listing ? (
            <Link href={`/ilan/?id=${encodeURIComponent(purchase.listingId)}`} className="font-display text-lg font-bold hover:underline">
              {purchase.listingTitle}
            </Link>
          ) : (
            <p className="font-display text-lg font-bold">{purchase.listingTitle}</p>
          )}
          <p className="mt-0.5 text-sm text-muted">
            {formatPrice(purchase.price)} · teslim {day(purchase.deliveredAt)}
            {purchase.accessories && ` · ${purchase.accessories}`}
          </p>
        </div>
      </div>

      <WarrantyLine purchase={purchase} />

      {purchase.confirmedAt ? (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden />
          Teslimi onayladın · {formatDateTime(purchase.confirmedAt)}
        </p>
      ) : (
        <div className="flex flex-col gap-3 rounded-lg bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">Ürünü ve aksesuarları teslim aldıysan, bilgiler doğruysa onayla.</p>
          <Button size="sm" onClick={confirm} disabled={confirming} className="shrink-0">
            Teslim aldım, bilgiler doğru
          </Button>
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      {purchase.issues.map((issue) => (
        <IssueView key={issue.id} issue={issue} />
      ))}

      {purchase.review && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-line px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            Yorumun
            <span className="flex text-fg" role="img" aria-label={`5 üzerinden ${purchase.review.rating} yıldız`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} aria-hidden className={cn("size-3.5", value <= purchase.review!.rating ? "fill-current" : "text-line-strong")} />
              ))}
            </span>
          </p>
          <p className="text-sm text-muted">{purchase.review.text}</p>
          <p className="text-xs text-subtle">{reviewStatusText[purchase.review.status]}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {listing && hasReport(listing) && (
          <Link
            href={`/ilan/rapor/?id=${encodeURIComponent(purchase.listingId)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm font-semibold hover:bg-surface"
          >
            <FileText className="size-4" aria-hidden />
            Kontrol raporu
          </Link>
        )}
        {left !== null && !openIssue && (
          <Button size="sm" variant="secondary" onClick={() => setDialog("issue")}>
            <ShieldAlert className="size-4" aria-hidden />
            Sorun bildir
          </Button>
        )}
        {!purchase.review && (
          <Button size="sm" variant="secondary" onClick={() => setDialog("review")}>
            <MessageSquareText className="size-4" aria-hidden />
            Yorum yaz
          </Button>
        )}
      </div>
      {left === null && purchase.warrantyUntil && (
        <p className="text-xs leading-relaxed text-subtle">
          Garanti süresi bitti, ama bir sorun varsa yine de bize yazabilirsin; yasal hakların saklıdır.
        </p>
      )}

      <IssueDialog purchase={purchase} open={dialog === "issue"} onClose={() => setDialog(null)} />
      <ReviewDialog purchase={purchase} open={dialog === "review"} onClose={() => setDialog(null)} />
    </article>
  );
};

/** Hesabım → "Satın aldıklarım": products bought from Kurozen, with the warranty, claims and the buyer's review. */
export const MyPurchases = ({ email }: { email: string | null }) => {
  const purchases = useServerPurchases(email);
  if (!serverMode || purchases.length === 0) return null;
  return (
    <section id="satin-aldiklarim" aria-labelledby="satin-aldiklarim-baslik" className="scroll-mt-32">
      <h2 id="satin-aldiklarim-baslik" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
        Satın aldıklarım
      </h2>
      <div className="mt-5 flex flex-col gap-4">
        {purchases.map((purchase) => (
          <PurchaseCard key={purchase.id} purchase={purchase} />
        ))}
      </div>
    </section>
  );
};
