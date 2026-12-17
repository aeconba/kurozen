"use client";

import { Check, Download, ImageIcon, Link2, Loader2, MessageCircle, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/labels";
import { usePhotoSrc } from "@/lib/photos";
import { renderShareImage, shareImageName } from "@/lib/share-image";
import { whatsappShare } from "@/lib/site-config";
import type { Listing } from "@/lib/types";
import { Button, buttonClass } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Notice } from "../ui/states";

type ImageState = { status: "idle" } | { status: "working" } | { status: "ready"; blob: Blob; url: string } | { status: "error"; message: string };

export const listingUrl = (listing: Listing) => {
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/\/(yonetim\/)?ilan\/?$/, "/ilan/");
  url.search = `?id=${encodeURIComponent(listing.id)}`;
  url.hash = "";
  return url.toString();
};

/** `onStudio` (panel only) puts a link to the Instagram Stüdyosu in place of the simple image. */
export const ShareDialog = ({ listing, open, onClose, onStudio }: { listing: Listing; open: boolean; onClose: () => void; onStudio?: () => void }) => {
  const cover = usePhotoSrc(listing.photos[0]);
  const [copied, setCopied] = useState(false);
  const [image, setImage] = useState<ImageState>({ status: "idle" });
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  // Free the preview when the dialog closes or the listing changes.
  useEffect(() => {
    if (image.status !== "ready") return;
    return () => URL.revokeObjectURL(image.url);
  }, [image]);
  useEffect(() => {
    if (!open) setImage({ status: "idle" });
  }, [open, listing.id]);

  const text = () => `${listing.title} · ${formatPrice(listing.price)}\n${listingUrl(listing)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(listingUrl(listing));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Bağlantıyı kopyala:", listingUrl(listing));
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: listing.title, text: `${listing.title} · ${formatPrice(listing.price)}`, url: listingUrl(listing) });
    } catch {
      // Closing the share sheet is not an error.
    }
  };

  const makeImage = async () => {
    setImage({ status: "working" });
    try {
      const blob = await renderShareImage(listing, cover.src);
      setImage({ status: "ready", blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setImage({ status: "error", message: error instanceof Error ? error.message : "Görsel oluşturulamadı." });
    }
  };

  const shareImage = async (blob: Blob) => {
    const file = new File([blob], shareImageName(listing), { type: "image/png" });
    try {
      await navigator.share({ files: [file], title: listing.title });
    } catch {
      // Cancelled.
    }
  };

  const canShareFiles =
    image.status === "ready" &&
    canNativeShare &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([image.blob], "x.png", { type: "image/png" })] });

  return (
    <Dialog open={open} onClose={onClose} title="İlanı paylaş" description={listing.title}>
      <div className="flex flex-col gap-6">
        <div className="grid gap-2 sm:grid-cols-2">
          <a href={whatsappShare(text())} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "justify-start")}>
            <MessageCircle className="size-4" aria-hidden />
            WhatsApp&rsquo;ta paylaş
            <span className="sr-only">(yeni sekmede açılır)</span>
          </a>
          <Button variant="secondary" onClick={copy} className="justify-start">
            {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
            <span aria-live="polite">{copied ? "Bağlantı kopyalandı" : "Bağlantıyı kopyala"}</span>
          </Button>
          {canNativeShare && (
            <Button variant="secondary" onClick={nativeShare} className="justify-start sm:col-span-2">
              <Share2 className="size-4" aria-hidden />
              Diğer uygulamalarla paylaş
            </Button>
          )}
        </div>

        <section aria-labelledby="paylasim-gorseli" className="rounded-xl border border-line p-4 sm:p-5">
          <h3 id="paylasim-gorseli" className="font-display text-base font-bold">
            Instagram Görseli
          </h3>
          <p className="mt-1 text-sm text-muted">
            {onStudio
              ? "Hikâye, gönderi ve kare boyutlarında; vitrin, teknik ve kampanya şablonlarıyla, kaydırmalı gönderi ve hazır açıklama metniyle."
              : "Fotoğraf, fiyat ve öne çıkan özelliklerle 1080×1350 boyutunda bir gönderi görseli hazırlar."}
          </p>

          {onStudio ? (
            <Button variant="secondary" className="mt-4" onClick={onStudio}>
              <ImageIcon className="size-4" aria-hidden />
              Instagram Stüdyosu&rsquo;nu Aç
            </Button>
          ) : image.status === "ready" ? (
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
              {/* eslint-disable-next-line @next/next/no-img-element -- generated blob preview */}
              <img src={image.url} alt={`${listing.title} için hazırlanan paylaşım görseli`} width={1080} height={1350} className="w-40 rounded-lg border border-line" />
              <div className="flex flex-col gap-2">
                <a href={image.url} download={shareImageName(listing)} className={buttonClass("primary", "md")}>
                  <Download className="size-4" aria-hidden />
                  Görseli indir
                </a>
                {canShareFiles && (
                  <Button variant="secondary" onClick={() => shareImage(image.blob)}>
                    <Share2 className="size-4" aria-hidden />
                    Görseli paylaş
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={makeImage}
              disabled={image.status === "working" || cover.status === "loading"}
            >
              {image.status === "working" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageIcon className="size-4" aria-hidden />}
              {image.status === "working" ? "Hazırlanıyor…" : "Görseli hazırla"}
            </Button>
          )}
          {image.status === "error" && (
            <Notice tone="danger" live className="mt-4">
              {image.message}
            </Notice>
          )}
        </section>
      </div>
    </Dialog>
  );
};
