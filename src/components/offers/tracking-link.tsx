"use client";

import { Check, Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { buildLink, offerLink } from "@/lib/my-records";
import { Button } from "../ui/button";
import { inputClass } from "../ui/styles";

const texts = {
  offer:
    "Teklifin bu tarayıcıda Hesabım sayfasında görünür. Başka bir cihazdan ya da tarayıcı verilerini sildikten sonra açmak için bu bağlantıyı sakla. Bağlantıyı açan herkes teklifini ve fotoğraflarını görebilir; kimseyle paylaşma.",
  build:
    "Talebin bu tarayıcıda Hesabım sayfasında görünür. Başka bir cihazdan ya da tarayıcı verilerini sildikten sonra açmak için bu bağlantıyı sakla. Bağlantıyı açan herkes talebini ve önerimizi görebilir; kimseyle paylaşma.",
};

/** The private link that opens an offer (or a build request) from any device. */
export const TrackingLink = ({ id, secret, compact = false, kind = "offer" }: { id: string; secret: string; compact?: boolean; kind?: "offer" | "build" }) => {
  const [copied, setCopied] = useState(false);
  const link = kind === "build" ? buildLink(id, secret) : offerLink(id, secret);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link stays selectable in the field.
    }
  };
  return (
    <div className="w-full rounded-xl border border-line bg-surface p-4 sm:p-5">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Link2 className="size-4" aria-hidden />
        Takip bağlantın
      </p>
      {!compact && <p className="mt-1.5 text-sm leading-relaxed text-muted">{texts[kind]}</p>}
      <div className="mt-3 flex gap-2">
        <label htmlFor={`takip-${id}`} className="sr-only">
          Takip bağlantısı
        </label>
        <input
          id={`takip-${id}`}
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
          className={inputClass(false, "min-w-0 font-mono text-xs")}
        />
        <Button variant="secondary" onClick={() => void copy()} className="shrink-0">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Kopyalandı" : "Kopyala"}
        </Button>
      </div>
    </div>
  );
};
