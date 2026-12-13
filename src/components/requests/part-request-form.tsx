"use client";

import { CheckCircle2 } from "lucide-react";
import { GoogleReviewLink } from "../google-review-link";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getSession, mutateDb } from "@/lib/client-store";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { rememberRequest } from "@/lib/my-records";
import { updateServerDb } from "@/lib/server-db";
import { addPartRequest, newId } from "@/lib/domain";
import { categories, categoryGroups, categoryLabel } from "@/lib/labels";
import type { ListingCategory, PartRequest } from "@/lib/types";
import {
  formatTrPhone,
  normalizeTrPhone,
  OFFER_LONG_TEXT_LIMIT,
  OFFER_TEXT_LIMIT,
  parsePrice,
  validatePartRequest,
  type PartRequestErrors,
} from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { Checkbox, Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useTurnstile } from "../ui/turnstile";
import { useSmsEnabled } from "@/lib/server-config";
import { emailChoiceError, emailPayload, emailStatusText, type EmailStatus } from "@/lib/email-proof";
import { EmailOptIn, noEmail } from "../email-opt-in";

type Values = {
  part: string;
  category: ListingCategory;
  maxBudget: string;
  note: string;
  name: string;
  phone: string;
  consent: boolean;
};

const isCategory = (value: string | null): value is ListingCategory =>
  value !== null && (categories as string[]).includes(value);

const initialValues = (params: URLSearchParams): Values => {
  const session = typeof window === "undefined" ? null : getSession();
  const category = params.get("kategori");
  return {
    part: (params.get("q") ?? "").slice(0, OFFER_TEXT_LIMIT),
    category: isCategory(category) ? category : "ekran-karti",
    maxBudget: "",
    note: "",
    name: "",
    phone: session ? formatTrPhone(session.phone) : "",
    consent: false,
  };
};

export const PartRequestForm = () => {
  const params = useSearchParams();
  const [values, setValues] = useState<Values>(() => initialValues(new URLSearchParams(params.toString())));
  const [errors, setErrors] = useState<PartRequestErrors & { form?: string }>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<{ phone: string; email: string | null } | null>(null);
  const [email, setEmail] = useState(noEmail);
  const [attempted, setAttempted] = useState(false);
  // With SMS sign-in the request is tied to the verified number of the session.
  const sms = useSmsEnabled();
  const verifiedPhone = sms && typeof window !== "undefined" ? getSession()?.phone : undefined;

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (touched[key] || errors[key as keyof PartRequestErrors]) {
      setErrors((current) => ({ ...current, [key]: validatePartRequest(next)[key as keyof PartRequestErrors] }));
    }
  };

  const blur = (key: keyof PartRequestErrors) => {
    setTouched((current) => ({ ...current, [key]: true }));
    setErrors((current) => ({ ...current, [key]: validatePartRequest(values)[key] }));
  };

  const shown = (key: keyof PartRequestErrors) => (touched[key] ? errors[key] : undefined);

  const [sending, setSending] = useState(false);
  const captcha = useTurnstile();

  const current = values;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const values = verifiedPhone ? { ...current, phone: formatTrPhone(verifiedPhone) } : current;
    const found = validatePartRequest(values);
    setErrors(found);
    setTouched({ part: true, maxBudget: true, name: true, phone: true, consent: true });
    setAttempted(true);
    if (Object.keys(found).length > 0 || emailChoiceError(email) || sending) return;
    const phone = normalizeTrPhone(values.phone) ?? values.phone;
    if (serverMode) {
      setSending(true);
      try {
        const turnstile = await captcha.token();
        const extra = emailPayload(email);
        const { request, key, email: emailResult } = await apiPost<{ request: PartRequest; key: string; email?: { status: EmailStatus } }>("requests/create", {
          turnstile,
          part: values.part,
          category: values.category,
          maxBudget: values.maxBudget.trim() ? parsePrice(values.maxBudget) : null,
          note: values.note,
          name: values.name,
          phone,
          ...extra,
        });
        rememberRequest(request, key);
        updateServerDb((db) => ({ ...db, requests: [request, ...db.requests] }));
        setSent({ phone: formatTrPhone(phone), email: emailStatusText(emailResult?.status ?? "none", extra.email ?? "") });
        window.scrollTo({ top: 0 });
      } catch (error) {
        setErrors({ form: errorText(error) });
      } finally {
        captcha.reset();
        setSending(false);
      }
      return;
    }
    try {
      mutateDb((db) =>
        addPartRequest(db, {
          id: newId("talep"),
          part: values.part,
          category: values.category,
          maxBudget: values.maxBudget.trim() ? parsePrice(values.maxBudget) : null,
          note: values.note,
          name: values.name,
          phone,
          now: new Date().toISOString(),
        }),
      );
      setSent({ phone: formatTrPhone(phone), email: null });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "Gönderilemedi, tekrar dene." });
    }
  };

  if (sms && !verifiedPhone) {
    const back = `/parca-talebi/${typeof window === "undefined" ? "" : window.location.search}`;
    return (
      <div className="flex max-w-xl flex-col items-start gap-4 rounded-2xl border border-line p-6 sm:p-8">
        <h2 className="font-display text-xl font-bold">Önce telefonunla giriş yap</h2>
        <p className="text-sm leading-relaxed text-muted">
          Parça bulunduğunda sana SMS ile haber verebilmemiz için talebi doğrulanmış bir numarayla bırakman gerekiyor.
          Numarana gelen kodla bir dakikada giriş yaparsın.
        </p>
        <ButtonLink href={`/giris/?sonra=${encodeURIComponent(back)}`}>Giriş yap</ButtonLink>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-5 rounded-2xl border border-line p-6 sm:p-8" role="status">
        <CheckCircle2 className="size-8 text-ok" aria-hidden />
        <div>
          <h2 className="font-display text-xl font-bold">Talebin alındı</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Aradığın parça elimize geçtiğinde {sent.phone} numarasına {sms ? "SMS ile haber vereceğiz" : "ulaşacağız"}. Vazgeçersen bu{" "}
            {sms
              ? "numarayla giriş yapıp Hesabım sayfasından talebini geri çekebilirsin."
              : serverMode
              ? "tarayıcıdan Hesabım sayfasına girip talebini geri çekebilirsin."
              : "numarayla giriş yapıp Hesabım sayfasından talebini geri çekebilirsin."}
          </p>
          {sent.email && <p className="mt-2 text-sm leading-relaxed text-fg">{sent.email}</p>}
        </div>
        {!serverMode && (
          <Notice tone="warn" title="Demo sürüm">
            Bu talep hiçbir yere gönderilmedi; yalnızca bu tarayıcıdaki demo yönetim panelinde görünür.
          </Notice>
        )}
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/ilanlar/">İlanlara dön</ButtonLink>
          <Button
            variant="secondary"
            onClick={() => {
              setSent(null);
              setValues((current) => ({ ...current, part: "", maxBudget: "", note: "", consent: false }));
              setTouched({});
              setAttempted(false);
            }}
          >
            Yeni talep
          </Button>
        </div>
        <GoogleReviewLink lead="Daha önce bizimle alışveriş yaptıysan deneyimini paylaşabilirsin:" />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex max-w-2xl flex-col gap-6">
      {errors.form && (
        <Notice tone="danger" live>
          {errors.form}
        </Notice>
      )}
      <Field label="Ne arıyorsun?" hint="Model ve önemli ayrıntılar, örneğin RTX 3060 12 GB ya da AM4 B550 anakart." error={shown("part")}>
        {(props) => (
          <input
            {...props}
            maxLength={OFFER_TEXT_LIMIT}
            value={values.part}
            onChange={(event) => set("part", event.target.value)}
            onBlur={() => blur("part")}
            className={inputClass(Boolean(shown("part")))}
          />
        )}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Kategori">
          {(props) => (
            <select {...props} value={values.category} onChange={(event) => set("category", event.target.value as ListingCategory)} className={inputClass(false)}>
              {categoryGroups.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {group.categories.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabel[category]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </Field>
        <Field label="En fazla bütçen (₺)" optional error={shown("maxBudget")}>
          {(props) => (
            <input
              {...props}
              inputMode="numeric"
              placeholder="9.000"
              value={values.maxBudget}
              onChange={(event) => set("maxBudget", event.target.value)}
              onBlur={() => {
                blur("maxBudget");
                const parsed = parsePrice(values.maxBudget);
                if (parsed) setValues((current) => ({ ...current, maxBudget: parsed.toLocaleString("tr-TR") }));
              }}
              className={inputClass(Boolean(shown("maxBudget")), "tabular-nums")}
            />
          )}
        </Field>
      </div>
      <Field label="Not" optional hint="Kondisyon beklentin, kutu/fatura isteği ya da uygun olduğun saatler.">
        {(props) => (
          <textarea
            {...props}
            rows={3}
            maxLength={OFFER_LONG_TEXT_LIMIT}
            value={values.note}
            onChange={(event) => set("note", event.target.value)}
            className={inputClass(false, "resize-y")}
          />
        )}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Adın" error={shown("name")}>
          {(props) => (
            <input
              {...props}
              autoComplete="name"
              value={values.name}
              onChange={(event) => set("name", event.target.value)}
              onBlur={() => blur("name")}
              className={inputClass(Boolean(shown("name")))}
            />
          )}
        </Field>
        <Field
          label="Cep telefonu"
          hint={verifiedPhone ? "Giriş yaptığın, doğrulanmış numara. Değiştirmek için çıkış yapıp diğer numarayla gir." : "Örnek: 0532 123 45 67"}
          error={shown("phone")}
        >
          {(props) => (
            <input
              {...props}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={verifiedPhone ? formatTrPhone(verifiedPhone) : values.phone}
              readOnly={Boolean(verifiedPhone)}
              onChange={(event) => set("phone", event.target.value)}
              onBlur={() => blur("phone")}
              className={inputClass(Boolean(shown("phone")))}
            />
          )}
        </Field>
      </div>
      <EmailOptIn value={email} onChange={setEmail} attempted={attempted} />
      <Checkbox checked={values.consent} onChange={(checked) => set("consent", checked)} error={shown("consent")}>
        Bilgilerimin bu talep için kullanılacağına dair{" "}
        <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
          KVKK aydınlatma metnini
        </Link>{" "}
        okudum.
      </Checkbox>
      {captcha.widget}
      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-subtle">Talep bırakmak bir satın alma taahhüdü değildir.</p>
        <Button type="submit" size="lg" disabled={sending}>
          Talebi gönder
        </Button>
      </div>
    </form>
  );
};
