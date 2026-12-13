"use client";

import { Bell, BellRing } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import { alertKeyFor, forgetAlert, rememberAlert, useAlertKeysVersion } from "@/lib/my-alerts";
import { useAccountsEnabled } from "@/lib/server-config";
import type { Listing } from "@/lib/types";
import { useCustomerMail } from "../email-opt-in";
import { useToast } from "../ui/toast";
import { useTurnstile } from "../ui/turnstile";

type Created = { alert: { id: string }; key: string };

const triggerClass =
  "inline-flex items-center gap-1.5 text-sm font-semibold text-muted underline-offset-4 transition-colors hover:text-fg hover:underline";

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
      <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <BellRing className="size-4 text-fg" aria-hidden />
        <span className="font-semibold text-fg">Fiyat alarmı kurulu</span>
        <span aria-hidden>·</span>
        <button type="button" onClick={remove} disabled={busy} aria-label="Fiyat alarmını kaldır" className={triggerClass}>
          Kaldır
        </button>
      </p>
    );
  } else if (mail && accounts && session) {
    content = (
      <button type="button" onClick={create} disabled={busy} className={triggerClass}>
        <Bell className="size-4" aria-hidden />
        Fiyat düşerse haber ver
      </button>
    );
  } else if (mail && accounts) {
    content = (
      <Link href={`/giris/?sonra=${encodeURIComponent(`/ilan/?id=${listing.id}`)}`} className={triggerClass}>
        <Bell className="size-4" aria-hidden />
        Fiyat alarmı için giriş yap
      </Link>
    );
  } else {
    return null;
  }

  return (
    <div className="mt-3">
      {content}
      {captcha.widget}
    </div>
  );
};
