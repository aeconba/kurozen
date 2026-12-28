"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getSession, mutateDb } from "@/lib/client-store";
import { RequireSession } from "../account/require-session";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { rememberBuild } from "@/lib/my-records";
import { customerBuild, updateServerDb } from "@/lib/server-db";
import { addBuildRequest, BUILD_MAX_BUDGET, BUILD_MIN_BUDGET, newId } from "@/lib/domain";
import { buildUsageLabels } from "@/lib/labels";
import type { BuildPart, BuildRequest, BuildUsage } from "@/lib/types";
import { formatTrPhone, normalizeContactPhone, OFFER_LONG_TEXT_LIMIT, parsePrice } from "@/lib/validation";
import { emailChoiceError, emailPayload, emailStatusText, type EmailStatus } from "@/lib/email-proof";
import { EmailOptIn, noEmail } from "../email-opt-in";
import { GoogleReviewLink } from "../google-review-link";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Checkbox, Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useTurnstile } from "../ui/turnstile";

const USAGES = Object.keys(buildUsageLabels) as BuildUsage[];

type Values = {
  budget: string;
  usage: BuildUsage | null;
  apps: string;
  includeMonitor: boolean;
  includePeripherals: boolean;
  note: string;
  name: string;
  phone: string;
  consent: boolean;
};
type Errors = Partial<Record<"budget" | "usage" | "name" | "phone" | "consent" | "form", string>>;

const validate = (values: Values): Errors => {
  const errors: Errors = {};
  const budget = parsePrice(values.budget);
  if (!budget || budget < BUILD_MIN_BUDGET || budget > BUILD_MAX_BUDGET) errors.budget = "Bütçeyi rakamla yaz, en az ₺1.000.";
  if (!values.usage) errors.usage = "Kullanım amacını seç.";
  if (values.name.trim().length < 2) errors.name = "Adını yaz.";
  if (!normalizeContactPhone(values.phone)) errors.phone = "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67. Yurt dışı numarası için başına + ve ülke kodunu ekle.";
  if (!values.consent) errors.consent = "Devam etmek için aydınlatma metnini okuduğunu onayla.";
  return errors;
};

const initialValues = (usage: BuildUsage | null, note = ""): Values => {
  const session = typeof window === "undefined" ? null : getSession();
  // "Bütçeye Göre" sends the visitor here with the budget they typed (?butce=25000).
  const fromAddress = typeof window === "undefined" ? null : parsePrice(new URLSearchParams(window.location.search).get("butce") ?? "");
  return {
    budget: fromAddress ? fromAddress.toLocaleString("tr-TR") : "",
    usage,
    apps: "",
    includeMonitor: false,
    includePeripherals: false,
    note,
    name: session?.name ?? "",
    phone: session ? formatTrPhone(session.phone) : "",
    consent: false,
  };
};

type FormProps = {
  /** From the PC Toplama Sihirbazı: the parts the visitor picked, shown on the form and sent with it. */
  parts?: BuildPart[];
  /** The wizard address (query) that reopens those parts, for the panel. */
  wizard?: string;
  /** A note to start from, such as the upgrade the visitor asks about on Sistemini Yükselt. */
  note?: string;
};

/**
 * "Bana sistem topla": budget, what it is for, the programs; the admin answers with a proposal. Members only.
 * `inDialog`: opened from the wizard or Sistemini Yükselt, inside a dialog that has its own title.
 */
export const BuildRequestForm = ({ inDialog = false, ...props }: FormProps & { inDialog?: boolean } = {}) => (
  <RequireSession
    compact={inDialog}
    title="Sistem talebi göndermek için giriş yap"
    text="Talebini ve hazırladığımız öneriyi hesabından takip edersin. E-posta adresine gelen kodla birkaç saniyede giriş yapabilirsin; hesabın yoksa kayıt olman bir dakika sürer."
  >
    {() => <BuildRequestFields {...props} />}
  </RequireSession>
);

const BuildRequestFields = ({ parts, wizard, note }: FormProps) => {
  const [values, setValues] = useState<Values>(() => initialValues(parts ? "oyun" : null, note));
  const [errors, setErrors] = useState<Errors>({});
  const [attempted, setAttempted] = useState(false);
  const [email, setEmail] = useState(noEmail);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ phone: string; email: string | null; build: BuildRequest; key: string | null } | null>(null);
  const captcha = useTurnstile();

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (attempted) setErrors(validate(next));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const current = values;
    const found = validate(current);
    setErrors(found);
    setAttempted(true);
    if (Object.keys(found).length > 0 || emailChoiceError(email) || sending || !current.usage) return;
    const phone = normalizeContactPhone(current.phone) ?? current.phone;
    const body = {
      budget: parsePrice(current.budget) ?? 0,
      usage: current.usage,
      apps: current.apps,
      includeMonitor: current.includeMonitor,
      includePeripherals: current.includePeripherals,
      note: current.note,
      name: current.name,
      phone,
      ...(parts && parts.length > 0 ? { parts, wizard: wizard ?? "" } : {}),
    };
    if (serverMode) {
      setSending(true);
      try {
        const turnstile = await captcha.token();
        const extra = emailPayload(email);
        const result = await apiPost<{ build: Parameters<typeof customerBuild>[0]; key: string; email?: { status: EmailStatus } }>("builds/create", { turnstile, ...body, ...extra });
        const build = customerBuild(result.build);
        rememberBuild(build.id, result.key);
        updateServerDb((db) => ({ ...db, builds: [build, ...db.builds.filter((item) => item.id !== build.id)] }));
        setSent({ phone: formatTrPhone(phone), email: emailStatusText(result.email?.status ?? "none", extra.email ?? ""), build, key: result.key });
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
      const id = newId("sistem");
      const holder: { build?: BuildRequest } = {};
      mutateDb((db) => {
        const next = addBuildRequest(db, { id, ...body, now: new Date().toISOString() });
        holder.build = next.builds[0];
        return next;
      });
      if (holder.build) setSent({ phone: formatTrPhone(phone), email: null, build: holder.build, key: null });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "Gönderilemedi, tekrar dene." });
    }
  };

  if (sent) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-5 rounded-2xl border border-line p-6 sm:p-8" role="status">
        <CheckCircle2 className="size-8 text-ok" aria-hidden />
        <div>
          <h2 className="font-display text-xl font-bold">Talebin Alındı</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Bütçene ve kullanımına göre bir öneri hazırlayıp {sent.phone} numarasından sana ulaşacağız. Önerimizi
            Hesabım sayfasındaki &ldquo;Sistem taleplerim&rdquo; bölümünde de görebilirsin.
          </p>
          {sent.email && <p className="mt-2 text-sm leading-relaxed text-fg">{sent.email}</p>}
        </div>
        {!serverMode && (
          <Notice tone="warn" title="Demo sürüm">
            Bu talep hiçbir yere gönderilmedi; yalnızca bu tarayıcıdaki demo yönetim panelinde görünür.
          </Notice>
        )}
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/hesabim/sistem/?id=${encodeURIComponent(sent.build.id)}`}>Talebimi gör</ButtonLink>
          <ButtonLink href="/ilanlar/" variant="secondary">
            İlanlara göz at
          </ButtonLink>
        </div>
        <GoogleReviewLink lead="Daha önce bizimle alışveriş yaptıysan deneyimini paylaşabilirsin:" />
      </div>
    );
  }

  const shown = (key: keyof Errors) => (attempted ? errors[key] : undefined);

  return (
    <form noValidate onSubmit={submit} className="flex max-w-2xl flex-col gap-6">
      {errors.form && (
        <Notice tone="danger" live>
          {errors.form}
        </Notice>
      )}
      {parts && parts.length > 0 && (
        <div className="rounded-xl border border-line bg-raised/50 p-4">
          <p className="text-sm font-semibold">Seçtiğin Parçalar</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-muted">
            {parts.map((part) => (
              <li key={`${part.slot}-${part.name}`}>{part.name}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-subtle">Bu listeyle birlikte gönderilir; eldeki ilanlara ve bütçene göre önerimizi hazırlarız.</p>
        </div>
      )}
      <Field label="Bütçen (₺)" error={shown("budget")}>
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            placeholder="30.000"
            value={values.budget}
            onChange={(event) => set("budget", event.target.value)}
            onBlur={() => {
              const parsed = parsePrice(values.budget);
              if (parsed) setValues((current) => ({ ...current, budget: parsed.toLocaleString("tr-TR") }));
            }}
            className={inputClass(Boolean(shown("budget")), "max-w-xs font-display text-lg tabular-nums")}
          />
        )}
      </Field>
      <fieldset className="flex flex-col gap-2" aria-describedby={shown("usage") ? "kullanim-hata" : undefined}>
        <legend className="text-sm font-medium text-fg">Ne için kullanacaksın?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {USAGES.map((usage) => {
            const selected = values.usage === usage;
            return (
              <label
                key={usage}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/40",
                  selected ? "border-fg bg-raised font-semibold text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <input type="radio" name="kullanim" value={usage} checked={selected} onChange={() => set("usage", usage)} className="size-4 accent-[var(--color-fg)]" />
                {buildUsageLabels[usage]}
              </label>
            );
          })}
        </div>
        {shown("usage") && (
          <p id="kullanim-hata" className="text-[13px] font-medium text-danger">
            {shown("usage")}
          </p>
        )}
      </fieldset>
      <Field label="Oynadığın oyunlar ya da kullandığın programlar" optional hint="Örn. Valorant, CS2, Blender">
        {(props) => (
          <input {...props} maxLength={300} value={values.apps} onChange={(event) => set("apps", event.target.value)} className={inputClass(false)} />
        )}
      </Field>
      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <Checkbox checked={values.includeMonitor} onChange={(checked) => set("includeMonitor", checked)}>
          Monitör de dahil olsun
        </Checkbox>
        <Checkbox checked={values.includePeripherals} onChange={(checked) => set("includePeripherals", checked)}>
          Klavye, mouse gibi çevre birimleri de dahil olsun
        </Checkbox>
      </div>
      <Field label="Not" optional hint="Örn. sessiz, beyaz kasa">
        {(props) => (
          <textarea
            {...props}
            rows={3}
            maxLength={Math.min(OFFER_LONG_TEXT_LIMIT, 1000)}
            value={values.note}
            onChange={(event) => set("note", event.target.value)}
            className={inputClass(false, "resize-y")}
          />
        )}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Adın" error={shown("name")}>
          {(props) => (
            <input {...props} autoComplete="name" value={values.name} onChange={(event) => set("name", event.target.value)} className={inputClass(Boolean(shown("name")))} />
          )}
        </Field>
        <Field
          label="Cep telefonu"
          hint="Hesabındaki numara; gerekirse değiştirebilirsin."
          error={shown("phone")}
        >
          {(props) => (
            <input
              {...props}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={values.phone}
              onChange={(event) => set("phone", event.target.value)}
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
