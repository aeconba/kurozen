"use client";

import { Bell, BellRing, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import { alertKeyFor, forgetAlert, rememberAlert, useAlertKeysVersion } from "@/lib/my-alerts";
import { useAccountsEnabled } from "@/lib/server-config";
import type { Listing } from "@/lib/types";
import { useCustomerMail } from "../email-opt-in";
import { cn } from "../ui/cn";
import { useToast } from "../ui/toast";
import { useTurnstile } from "../ui/turnstile";

type Created = { alert: { id: string }; key: string };

const rowClass =
  "group flex w-full items-center gap-3 rounded-xl border p-2.5 pr-3.5 text-left transition-colors duration-150 focus-visible:outline-offset-2";

/** The bell in its square; it rings on hover where motion is allowed. */
const BellIcon = ({ on }: { on?: boolean }) => (
  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-ok-soft text-ok" : "bg-inverse text-inverse-fg")}>
    {on ? (
      <BellRing className="size-[18px]" aria-hidden />
    ) : (
      <Bell className="size-[18px] origin-top motion-safe:group-hover:animate-[bell-ring_0.6s_ease-in-out]" aria-hidden />
    )}
  </span>
);

const Texts = ({ title, text }: { title: string; text: string }) => (
  <span className="min-w-0 flex-1">
    <span className="block text-sm font-semibold">{title}</span>
    <span className="block text-xs text-muted">{text}</span>
  </span>
);

/**
 * "Fiyat düşerse haber ver" under the price. Server build only, and only when customer e-mail is on: signed in it is
 * one tap (the e-mail goes to the account's address, verified at sign-up); signed out it asks for sign-in first.
 */
export const PriceAlert = ({ listing }: { listing: Listing }) => {
  const accounts = useAccountsEnabled();
  const mail = useCustomerMail();
  const { session } = useSession();
  const toast = useToast();
  const captcha = useTurnstile();
  const stored = useAlertKeysVersion();
  const existing = stored ? alertKeyFor(listing.id) : null;
  const [busy, setBusy] = useState(false);

  if (!serverMode || (listing.status !== "yayinda" && listing.status !== "rezerve")) return null;

  const create = async () => {
    if (busy || !session) return;
    setBusy(true);
    try {
      const turnstile = await captcha.token();
      const result = await apiPost<Created>("alerts/create", { turnstile, listingId: listing.id });
      rememberAlert(result.alert.id, listing.id, result.key);
      toast(`Fiyat düşerse ${session.email} adresine e-posta göndereceğiz`);
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      captcha.reset();
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || busy) return;
    setBusy(true);
    try {
      // An alert the server no longer has is simply forgotten here.
      await apiPost("alerts/remove", existing).catch((error) => {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      });
      forgetAlert(existing.id);
      toast("Fiyat alarmı kaldırıldı");
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(false);
    }
  };

  let content;
  if (existing) {
    content = (
      <div className={cn(rowClass, "border-line bg-surface")}>
        <BellIcon on />
        <Texts title="Fiyat alarmı kurulu" text="Fiyat düşerse e-postayla haber vereceğiz." />
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          aria-label="Fiyat alarmını kaldır"
          className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted transition-colors duration-150 hover:bg-raised hover:text-fg"
        >
          Kaldır
        </button>
      </div>
    );
  } else if (mail && accounts && session) {
    content = (
      <button type="button" onClick={create} disabled={busy} className={cn(rowClass, "border-line bg-canvas hover:border-line-strong hover:bg-surface")}>
        <BellIcon />
        <Texts title="Fiyat düşerse haber ver" text="Fiyat düşünce e-postayla haber veririz." />
        <ChevronRight className="size-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
      </button>
    );
  } else if (mail && accounts) {
    content = (
      <Link
        href={`/giris/?sonra=${encodeURIComponent(`/ilan/?id=${listing.id}`)}`}
        className={cn(rowClass, "border-line bg-canvas hover:border-line-strong hover:bg-surface")}
      >
        <BellIcon />
        <Texts title="Fiyat alarmı için giriş yap" text="Fiyat düşünce e-postayla haber veririz." />
        <ChevronRight className="size-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
      </Link>
    );
  } else {
    return null;
  }

  return (
    <div className="mt-4">
      {content}
      {captcha.widget}
    </div>
  );
};
