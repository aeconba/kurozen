"use client";

import { Bell, BellRing, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import { emailChoiceError, emailPayload, emailStatusText, readEmailProof, type EmailStatus } from "@/lib/email-proof";
import { formatPrice } from "@/lib/labels";
import { alertKeyFor, forgetAlert, rememberAlert, useAlertKeysVersion } from "@/lib/my-alerts";
import { useSmsEnabled } from "@/lib/server-config";
import type { Listing } from "@/lib/types";
import { maskPhone } from "@/lib/validation";
import { useCustomerMail } from "../email-opt-in";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { useTurnstile } from "../ui/turnstile";

type Created = { alert: { id: string }; key: string; channel: "sms" | "mail"; email?: { status: EmailStatus } };

const triggerClass =
  "inline-flex items-center gap-1.5 text-sm font-semibold text-muted underline-offset-4 transition-colors hover:text-fg hover:underline";

/**
 * "Fiyat düşerse haber ver" under the price. Server build only, and only where a message can really be sent: an SMS
 * to the signed-in phone, or an e-mail when customer e-mail is switched on. Otherwise it is not shown at all.
 */
export const PriceAlert = ({ listing }: { listing: Listing }) => {
  const sms = useSmsEnabled();
  const mail = useCustomerMail();
  const { session } = useSession();
  const toast = useToast();
  const captcha = useTurnstile();
  const stored = useAlertKeysVersion();
  const existing = stored ? alertKeyFor(listing.id) : null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!serverMode || (listing.status !== "yayinda" && listing.status !== "rezerve")) return null;

  const create = async (extra: { email?: string; emailProof?: string }) => {
    const turnstile = await captcha.token();
    try {
      const result = await apiPost<Created>("alerts/create", { turnstile, listingId: listing.id, ...extra });
      rememberAlert(result.alert.id, listing.id, result.key);
      return result;
    } finally {
      captcha.reset();
    }
  };

  const createBySms = async () => {
    if (busy || !session) return;
    setBusy(true);
    try {
      await create({});
      toast(`Fiyat düşerse ${maskPhone(session.phone)} numarasına SMS göndereceğiz`);
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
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
  } else if (sms && session) {
    content = (
      <button type="button" onClick={createBySms} disabled={busy} className={triggerClass}>
        <Bell className="size-4" aria-hidden />
        Fiyat düşerse haber ver
      </button>
    );
  } else if (mail) {
    content = (
      <button type="button" onClick={() => setOpen(true)} className={triggerClass}>
        <Bell className="size-4" aria-hidden />
        Fiyat düşerse haber ver
      </button>
    );
  } else if (sms) {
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
      {/* One widget: inside the dialog while it is open (outside a modal dialog it could not be clicked). */}
      {!open && captcha.widget}
      {mail && <AlertDialog listing={listing} open={open} onClose={() => setOpen(false)} create={create} widget={open ? captcha.widget : null} />}
    </div>
  );
};

const AlertDialog = ({
  listing,
  open,
  onClose,
  create,
  widget,
}: {
  listing: Listing;
  open: boolean;
  onClose: () => void;
  create: (extra: { email?: string; emailProof?: string }) => Promise<Created>;
  widget: ReactNode;
}) => {
  const [email, setEmail] = useState(() => (typeof window === "undefined" ? "" : (readEmailProof()?.email ?? "")));
  const [blurred, setBlurred] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const error = attempted || blurred ? emailChoiceError({ wanted: true, email }) : undefined;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (emailChoiceError({ wanted: true, email }) || sending) return;
    setSending(true);
    setFormError(null);
    try {
      const extra = emailPayload({ wanted: true, email });
      const result = await create(extra);
      setDone(emailStatusText(result.email?.status ?? "none", extra.email ?? "") ?? "Fiyat düşerse sana haber vereceğiz.");
    } catch (failure) {
      setFormError(errorText(failure));
    } finally {
      setSending(false);
    }
  };

  const close = () => {
    onClose();
    if (done) {
      setDone(null);
      setAttempted(false);
      setBlurred(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} title="Fiyat alarmı" description={listing.title}>
      {done ? (
        <div className="flex flex-col items-start gap-4" role="status">
          <CheckCircle2 className="size-8 text-ok" aria-hidden />
          <div>
            <p className="font-display text-lg font-bold">Fiyat alarmı kuruldu</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{done}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">Alarmlarını Hesabım sayfasından görebilir, istediğin zaman kaldırabilirsin.</p>
          </div>
          <Button onClick={close}>Tamam</Button>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          {formError && (
            <Notice tone="danger" live>
              {formError}
            </Notice>
          )}
          <p className="text-sm leading-relaxed text-muted">
            Şu anki fiyat <strong className="font-semibold text-fg tabular-nums">{formatPrice(listing.price)}</strong>. Fiyat bunun
            altına düşerse sana bir e-posta göndeririz.
          </p>
          <Field label="E-posta adresin" hint="İlk seferde adresine bir doğrulama bağlantısı gelir." error={error}>
            {(props) => (
              <input
                {...props}
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={190}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onBlur={() => setBlurred(true)}
                className={inputClass(Boolean(error))}
              />
            )}
          </Field>
          <p className="text-xs leading-relaxed text-subtle">
            Adresin yalnızca bu alarm için kullanılır; her e-postada durdurma bağlantısı bulunur. Ayrıntılar için{" "}
            <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-muted underline underline-offset-2">
              KVKK aydınlatma metni
            </Link>
            .
          </p>
          {widget}
          <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={sending}>
              Alarmı kur
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
};
