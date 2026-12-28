"use client";

import { CheckCircle2 } from "lucide-react";
import { GoogleReviewLink } from "../google-review-link";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { getSession, mutateDb, useSession } from "@/lib/client-store";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { addBundleInterest, addInterest, newId } from "@/lib/domain";
import { clearBundle } from "@/lib/browser-lists";
import { formatPrice } from "@/lib/labels";
import type { Interest, Listing } from "@/lib/types";
import { rememberInterest } from "@/lib/my-records";
import { customerInterest, updateServerDb } from "@/lib/server-db";
import { formatTrPhone, normalizeContactPhone } from "@/lib/validation";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Checkbox, Field } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { SignInNote } from "../account/sign-in-prompt";
import { inputClass } from "../ui/styles";
import { useTurnstile } from "../ui/turnstile";
import { emailChoiceError, emailPayload, emailStatusText, type EmailStatus } from "@/lib/email-proof";
import { EmailOptIn, noEmail } from "../email-opt-in";
import { useMeeting } from "@/lib/server-config";
import type { VisitTime } from "@/lib/visits";
import { VisitPicker } from "./visit-picker";

type Errors = Partial<Record<"name" | "phone" | "consent" | "form", string>>;

const validate = (values: { name: string; phone: string; consent: boolean }): Errors => {
  const errors: Errors = {};
  if (values.name.trim().length < 2) errors.name = "Adını yaz.";
  if (!normalizeContactPhone(values.phone)) errors.phone = "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67. Yurt dışı numarası için başına + ve ülke kodunu ekle.";
  if (!values.consent) errors.consent = "Devam etmek için aydınlatma metnini okuduğunu onayla.";
  return errors;
};

/**
 * `visit`: opened from "Görmeye Gel", so the viewing times are asked for from the start.
 * `bundle`: "Birlikte almak istiyorum", one request for all these listings (`listing` is the first of them).
 */
export const InterestDialog = ({
  listing,
  open,
  onClose,
  visit = false,
  bundle,
}: {
  listing: Listing;
  open: boolean;
  onClose: () => void;
  visit?: boolean;
  bundle?: Listing[];
}) => {
  const [values, setValues] = useState(() => {
    const session = typeof window === "undefined" ? null : getSession();
    // Signed in: name and number come from the account and stay editable for this one request.
    return { name: session?.name ?? "", phone: session ? formatTrPhone(session.phone) : "", message: "", consent: false };
  });
  const { ready, session } = useSession();
  const signedIn = session !== null;
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState(noEmail);
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [visitSent, setVisitSent] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const meeting = useMeeting();
  const [wantsVisit, setWantsVisit] = useState(false);
  const [visitOptions, setVisitOptions] = useState<VisitTime[]>([]);
  useEffect(() => {
    if (open) setWantsVisit(visit);
  }, [open, visit]);
  const visitError = meeting && wantsVisit && visitOptions.length === 0 ? "En az bir zaman işaretle ya da kutunun işaretini kaldır." : undefined;

  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (touched[key] || errors[key as keyof Errors]) {
      const fresh = validate(next);
      setErrors((current) => ({ ...current, [key]: fresh[key as keyof Errors] }));
    }
  };

  const blur = (key: "name" | "phone") => {
    setTouched((current) => ({ ...current, [key]: true }));
    setErrors((current) => ({ ...current, [key]: validate(values)[key] }));
  };

  const [sending, setSending] = useState(false);
  const captcha = useTurnstile();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setTouched({ name: true, phone: true, consent: true });
    setAttempted(true);
    if (Object.keys(found).length > 0 || emailChoiceError(email) || visitError || sending) return;
    if (serverMode) {
      setSending(true);
      try {
        const turnstile = await captcha.token();
        const extra = emailPayload(email);
        const result = await apiPost<{ key?: string; interest?: Interest; email?: { status: EmailStatus } }>("interests/create", {
          turnstile,
          ...(bundle ? { listingIds: bundle.map((item) => item.id) } : { listingId: listing.id }),
          name: values.name,
          phone: normalizeContactPhone(values.phone) ?? values.phone,
          message: values.message,
          ...(meeting && wantsVisit && visitOptions.length > 0 ? { visitOptions } : {}),
          ...extra,
        });
        const created = result.interest;
        if (created && result.key) {
          // Kept on this device so "İlgilendiğim ilanlar" can show it, with the visit time once it is set.
          rememberInterest(created.id, result.key);
          updateServerDb((db) => ({ ...db, interests: [customerInterest(created), ...db.interests.filter((item) => item.id !== created.id)] }));
        }
        setVisitSent(meeting !== null && wantsVisit && visitOptions.length > 0);
        setEmailNote(emailStatusText(result.email?.status ?? "none", extra.email ?? ""));
        setSent(true);
        if (bundle) clearBundle();
      } catch (error) {
        setErrors({ form: errorText(error) });
      } finally {
        captcha.reset();
        setSending(false);
      }
      return;
    }
    try {
      const base = {
        id: newId("ilgi"),
        name: values.name,
        phone: normalizeContactPhone(values.phone) ?? values.phone,
        message: values.message,
        now: new Date().toISOString(),
      };
      mutateDb((db) =>
        bundle ? addBundleInterest(db, { ...base, listingIds: bundle.map((item) => item.id) }) : addInterest(db, { ...base, listingId: listing.id }),
      );
      setSent(true);
      if (bundle) clearBundle();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "Gönderilemedi, tekrar dene." });
    }
  };

  const close = () => {
    onClose();
    if (sent) {
      setSent(false);
      setAttempted(false);
      setEmailNote(null);
      setWantsVisit(false);
      setVisitOptions([]);
      setVisitSent(false);
      setValues((current) => ({ ...current, message: "", consent: false }));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={bundle ? "Birlikte almak istiyorum" : visit ? "Görmeye gel" : "İlgini bildir"}
      description={bundle ? `${bundle.length} ilan · ayrı ayrı toplam ${formatPrice(bundle.reduce((sum, item) => sum + item.price, 0))}` : listing.title}
    >
      {sent ? (
        <div className="flex flex-col items-start gap-4" role="status">
          <CheckCircle2 className="size-8 text-ok" aria-hidden />
          <div>
            <p className="font-display text-lg font-bold">{bundle ? "İsteğin iletildi" : "İlgin iletildi"}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {bundle
                ? "Paket fiyatını hazırlayınca Hesabım'daki İlgilendiğim ilanlar bölümünde görünecek; seninle " + values.phone + " numarasından da iletişime geçebiliriz."
                : `Kurozen Gear seninle ${values.phone} numarasından iletişime geçecek.`}
            </p>
            {visitSent && <p className="mt-2 text-sm leading-relaxed text-fg">Görme zamanını onaylayınca haber vereceğiz.</p>}
            {emailNote && <p className="mt-2 text-sm leading-relaxed text-fg">{emailNote}</p>}
          </div>
          {!serverMode && (
            <Notice tone="warn" title="Demo sürüm">
              Bu bildirim hiçbir yere gönderilmedi; yalnızca bu tarayıcıdaki demo yönetim panelinde görünür.
            </Notice>
          )}
          <GoogleReviewLink lead="Daha önce bizimle alışveriş yaptıysan deneyimini paylaşabilirsin:" />
          <Button onClick={close}>Tamam</Button>
        </div>
      ) : !ready ? (
        <LoadingBlock rows={2} />
      ) : !signedIn ? (
        <SignInNote
          title={bundle ? "Paket fiyatı istemek için giriş yap" : visit ? "Görmeye gelmek için giriş yap" : "İlgini bildirmek için giriş yap"}
          text="İsteğin hesabına bağlanır, durumunu Hesabım'dan takip edersin. E-posta adresine gelen kodla birkaç saniyede giriş yapabilirsin; hesabın yoksa kayıt olman bir dakika sürer."
        />
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          {errors.form && (
            <Notice tone="danger" live>
              {errors.form}
            </Notice>
          )}
          <Field label="Adın" error={touched.name ? errors.name : undefined}>
            {(props) => (
              <input
                {...props}
                autoComplete="name"
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
                onBlur={() => blur("name")}
                className={inputClass(Boolean(touched.name && errors.name))}
              />
            )}
          </Field>
          <Field label="Cep telefonu" hint="Hesabındaki numara; gerekirse değiştirebilirsin." error={touched.phone ? errors.phone : undefined}>
            {(props) => (
              <input
                {...props}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={values.phone}
                onChange={(event) => set("phone", event.target.value)}
                onBlur={() => blur("phone")}
                className={inputClass(Boolean(touched.phone && errors.phone))}
              />
            )}
          </Field>
          {bundle && (
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line text-sm" aria-label="Birlikte istenen ilanlar">
              {bundle.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 truncate">{item.title}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatPrice(item.price)}</span>
                </li>
              ))}
            </ul>
          )}
          <Field label="Mesajın" optional hint={bundle ? "Örneğin hedeflediğin fiyat ya da uygun olduğun saatler." : "Örneğin uygun olduğun saatler ya da sorun."}>
            {(props) => (
              <textarea
                {...props}
                rows={3}
                maxLength={500}
                value={values.message}
                onChange={(event) => set("message", event.target.value)}
                className={inputClass(false, "resize-y")}
              />
            )}
          </Field>
          {meeting && (
            <div className="flex flex-col gap-3">
              <Checkbox checked={wantsVisit} onChange={setWantsVisit}>
                Görmeye gelmek istiyorum
                <span className="block text-xs text-subtle">İsteğe bağlı. Uygun zamanları işaretle, biz onaylayalım.</span>
              </Checkbox>
              {wantsVisit && <VisitPicker meeting={meeting} value={visitOptions} onChange={setVisitOptions} error={attempted ? visitError : undefined} />}
            </div>
          )}
          <EmailOptIn value={email} onChange={setEmail} attempted={attempted} />
          <Checkbox checked={values.consent} onChange={(checked) => set("consent", checked)} error={touched.consent ? errors.consent : undefined}>
            Bilgilerimin bu talep için kullanılacağına dair{" "}
            <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
              KVKK aydınlatma metnini
            </Link>{" "}
            okudum.
          </Checkbox>
          {captcha.widget}
          <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={sending}>{bundle ? "Paket fiyatı iste" : "İlgimi bildir"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
};
