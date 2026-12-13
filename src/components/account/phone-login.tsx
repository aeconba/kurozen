"use client";

import { ArrowLeft, Check, CircleAlert, KeyRound, Loader2, RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { setMarketingConsent, signIn, useSession } from "@/lib/client-store";
import { ApiError, apiPost, serverMode } from "@/lib/api";
import { useServerConfig } from "@/lib/server-config";
import { refreshServerDb } from "@/lib/server-db";
import { OTP_MAX_ATTEMPTS, OTP_RESEND_MS, requestDemoCode, verifyDemoCode } from "@/lib/otp";
import { DEMO_SELLER_PHONE } from "@/lib/seed";
import { runAuthTransition } from "@/lib/splash";
import { DEFAULT_DIAL_CODE, dialCodes, formatPhoneIntl, formatTrPhone, maskPhone, normalizePhone } from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Checkbox, Field } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { useTurnstile } from "../ui/turnstile";

/** Only same-site relative paths are accepted ("//host" and "/\\host" would leave the site). */
const safeNext = (value: string | null) =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/hesabim/";

/** Short pause so the "preparing the code" state is visible; a real SMS request would take this long or longer. */
const SEND_DELAY_MS = 600;

/** demoCode is empty when the code was really sent by SMS. */
type CodeStep = { kind: "code"; phone: string; demoCode: string; issuedAt: number; expiresAt: number; resendMs: number; resent: boolean };
type VerifyResult = { result: "ok" | "wrong" | "expired" | "locked" | "none" | "missing"; attemptsLeft?: number };
type Step = { kind: "phone" } | CodeStep;
type CodeProblem = { message: string; needsNewCode: boolean };

const useNow = (active: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
};

const formatSeconds = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const phoneExample = (dialCode: string) =>
  dialCode === DEFAULT_DIAL_CODE ? "Örnek: 0532 123 45 67" : "Ülke kodu olmadan yaz, örneğin 1512 3456789.";

const phoneErrorText = (dialCode: string) =>
  dialCode === DEFAULT_DIAL_CODE
    ? "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67."
    : "Numarayı ülke kodu olmadan, 6–12 rakam olarak yaz.";

const Stepper = ({ current }: { current: 1 | 2 }) => (
  <ol aria-label="Giriş adımları" className="grid grid-cols-2 gap-3">
    {(["Telefon", "Doğrulama"] as const).map((label, index) => {
      const number = (index + 1) as 1 | 2;
      const done = number < current;
      const active = number === current;
      return (
        <li key={label} aria-current={active ? "step" : undefined} className="flex flex-col gap-2">
          <span className={cn("h-1 rounded-full", done || active ? "bg-fg" : "bg-line")} aria-hidden />
          <span className={cn("flex items-center gap-2 text-xs font-semibold", active ? "text-fg" : "text-subtle")}>
            <span
              aria-hidden
              className={cn(
                "flex size-5 items-center justify-center rounded-full font-display text-[11px] tabular-nums",
                done ? "bg-fg text-canvas" : active ? "border border-fg" : "border border-line-strong",
              )}
            >
              {done ? <Check className="size-3" strokeWidth={3} /> : number}
            </span>
            {number}. {label}
            {done && <span className="sr-only">(tamamlandı)</span>}
          </span>
        </li>
      );
    })}
  </ol>
);

export const PhoneLogin = () => {
  const router = useRouter();
  const toast = useToast();
  const next = safeNext(useSearchParams().get("sonra"));
  const { ready, session } = useSession();
  const [step, setStep] = useState<Step>({ kind: "phone" });
  const [dialCode, setDialCode] = useState<string>(DEFAULT_DIAL_CODE);
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState<string>();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState<string>();
  const [marketing, setMarketing] = useState(false);
  const [sending, setSending] = useState(false);
  const captcha = useTurnstile();
  const [code, setCode] = useState("");
  const [codeProblem, setCodeProblem] = useState<CodeProblem>();
  const [attemptsLeft, setAttemptsLeft] = useState(OTP_MAX_ATTEMPTS);
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const now = useNow(step.kind === "code");
  const config = useServerConfig();
  // Server build: SMS sign-in when NetGSM is configured, otherwise the number is taken as given (no code).
  const sms = config?.sms === true;
  const noCode = serverMode && !sms;

  useEffect(() => {
    if (step.kind === "code") codeRef.current?.focus();
  }, [step]);

  if (!ready || (serverMode && config === null)) return <LoadingBlock rows={2} />;

  if (session && step.kind === "phone") {
    return (
      <div className="flex flex-col gap-5">
        <Notice tone="ok" title="Zaten giriş yaptın">
          {maskPhone(session.phone)} numarasıyla giriş yapılmış.
        </Notice>
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href={next}>Devam et</ButtonLink>
          <ButtonLink href="/hesabim/" variant="secondary">
            Hesabım
          </ButtonLink>
        </div>
      </div>
    );
  }

  const normalized = normalizePhone(phoneInput, dialCode);

  const showCodeStep = (step: Omit<CodeStep, "kind">, attempts: number) => {
    setStep({ kind: "code", ...step });
    setCode("");
    setCodeProblem(undefined);
    setAttemptsLeft(attempts);
  };

  const issueCode = async (phone: string, resent: boolean) => {
    if (!sms) {
      const issued = requestDemoCode(phone);
      showCodeStep({ phone, demoCode: issued.code, issuedAt: Date.now(), expiresAt: issued.expiresAt, resendMs: OTP_RESEND_MS, resent }, OTP_MAX_ATTEMPTS);
      return true;
    }
    try {
      const turnstile = await captcha.token();
      captcha.reset();
      const sent = await apiPost<{ expiresIn: number; resendIn: number; attempts: number }>("customer/otp/send", { phone, turnstile });
      const issuedAt = Date.now();
      showCodeStep({ phone, demoCode: "", issuedAt, expiresAt: issuedAt + sent.expiresIn * 1000, resendMs: sent.resendIn * 1000, resent }, sent.attempts);
      return true;
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Kod gönderilemedi. Bağlantını kontrol edip tekrar dene.";
      if (resent) setCodeProblem({ message, needsNewCode: true });
      else setPhoneError(message);
      return false;
    }
  };

  const submitPhone = (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const phoneProblem = normalized ? undefined : phoneErrorText(dialCode);
    const termsProblem = termsAccepted ? undefined : "Devam etmek için kullanım koşullarını kabul etmelisin.";
    setPhoneError(phoneProblem);
    setTermsError(termsProblem);
    if (!normalized || termsProblem) return;
    if (noCode) {
      // SMS is off: the number is only used to reach the visitor, so it is taken as given. A verified session
      // left from when SMS was on is closed first, so new records never go to that other number.
      const phone = normalized;
      setSending(true);
      void apiPost("customer/logout", {}).catch(() => undefined);
      void runAuthTransition("Devam ediliyor", () => {
        signIn(phone);
        router.replace(next);
      });
      return;
    }
    setSending(true);
    if (sms) {
      void issueCode(normalized, false).finally(() => setSending(false));
      return;
    }
    window.setTimeout(() => {
      setSending(false);
      void issueCode(normalized, false);
    }, SEND_DELAY_MS);
  };

  const finishSignIn = (phone: string) => {
    setVerified(true);
    setCodeProblem(undefined);
    void runAuthTransition("Giriş yapılıyor", () => {
      signIn(phone);
      // The verified number's offers and requests are on the server: load them for this device.
      if (serverMode) void refreshServerDb(true);
      if (marketing && !serverMode) setMarketingConsent(phone, true);
      toast("Giriş yapıldı");
      router.replace(next);
    });
  };

  const showVerifyResult = ({ result, attemptsLeft: left }: VerifyResult) => {
    if (result === "wrong") {
      const remaining = left ?? attemptsLeft - 1;
      setAttemptsLeft(remaining);
      setCodeProblem({ message: `Kod hatalı. ${remaining} deneme hakkın kaldı.`, needsNewCode: false });
    } else if (result === "expired") {
      setCodeProblem({ message: "Kodun süresi doldu. Yeni kod iste.", needsNewCode: true });
    } else if (result === "locked") {
      setAttemptsLeft(0);
      setCodeProblem({ message: "Çok fazla hatalı deneme yapıldı. Güvenliğin için bu kod iptal edildi; yeni kod iste.", needsNewCode: true });
    } else {
      setCodeProblem({ message: "Geçerli bir kod yok. Yeni kod iste.", needsNewCode: true });
    }
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    if (step.kind !== "code" || verified) return;
    if (!/^\d{6}$/.test(code)) {
      setCodeProblem({ message: "Kod 6 haneli olmalı.", needsNewCode: false });
      return;
    }
    const phone = step.phone;
    if (!sms) {
      const result = verifyDemoCode(phone, code);
      if (result === "ok") finishSignIn(phone);
      else showVerifyResult({ result });
      return;
    }
    setChecking(true);
    apiPost<VerifyResult & { phone?: string }>("customer/otp/verify", { phone, code })
      .then((answer) => (answer.result === "ok" ? finishSignIn(answer.phone ?? phone) : showVerifyResult(answer)))
      .catch((error) =>
        setCodeProblem({ message: error instanceof ApiError ? error.message : "Kod doğrulanamadı. Bağlantını kontrol edip tekrar dene.", needsNewCode: false }),
      )
      .finally(() => setChecking(false));
  };

  if (step.kind === "code") {
    const expiresIn = step.expiresAt - now;
    const resendIn = step.issuedAt + step.resendMs - now;
    const expired = expiresIn <= 0;
    const blocked = expired || Boolean(codeProblem?.needsNewCode);
    const codeHint = expired
      ? undefined
      : `${formatSeconds(expiresIn)} içinde geçerliliğini yitirir · ${attemptsLeft} deneme hakkın var`;

    return (
      <div className="flex flex-col gap-7">
        <Stepper current={2} />
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Kodu gir
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            <span className="font-semibold tabular-nums text-fg">{formatPhoneIntl(step.phone)}</span>{" "}
            {step.demoCode ? "numarası için 6 haneli kod oluşturuldu." : "numarasına 6 haneli kodu SMS ile gönderdik."}{" "}
            <button
              type="button"
              disabled={verified}
              onClick={() => {
                setStep({ kind: "phone" });
                setCodeProblem(undefined);
              }}
              className="inline-flex items-center gap-1 font-semibold text-fg underline underline-offset-2 disabled:opacity-50"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Numarayı değiştir
            </button>
          </p>
        </div>

        {step.demoCode && (
        <div className="rounded-xl border-2 border-dashed border-warn bg-warn-soft p-4 text-warn">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" aria-hidden />
            Demo modu: SMS gönderilmedi
          </p>
          <p className="mt-1.5 text-sm leading-relaxed">
            Gerçek sürümde kod telefonuna SMS ile gelir. Bu demoda kod yalnızca burada görünür:{" "}
            <span className="font-display text-base font-bold tracking-[0.3em] tabular-nums">{step.demoCode}</span>
          </p>
          <button
            type="button"
            disabled={verified || blocked}
            onClick={() => {
              setCode(step.demoCode);
              setCodeProblem(undefined);
            }}
            className="mt-2 text-sm font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-60"
          >
            Kodu otomatik doldur
          </button>
        </div>
        )}

        <form noValidate onSubmit={submitCode} className="flex flex-col gap-5">
          <Field label="Doğrulama kodu" hint={codeHint} error={codeProblem?.message ?? (expired ? "Kodun süresi doldu. Yeni kod iste." : undefined)}>
            {(props) => (
              <input
                {...props}
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                readOnly={verified}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  if (codeProblem && !codeProblem.needsNewCode) setCodeProblem(undefined);
                }}
                className={inputClass(
                  Boolean(codeProblem) || expired,
                  cn("h-14 max-w-64 text-center font-display text-2xl tracking-[0.45em] tabular-nums", verified && "border-ok"),
                )}
              />
            )}
          </Field>

          {sms && captcha.widget}
          <div role="status" aria-live="polite" className="min-h-5 text-sm">
            {verified && (
              <span className="inline-flex items-center gap-2 font-semibold text-ok">
                <Check className="size-4" aria-hidden />
                Numaran doğrulandı, giriş yapılıyor…
              </span>
            )}
            {!verified && step.resent && !codeProblem && !expired && (
              <span className="text-muted">{step.demoCode ? "Yeni kod oluşturuldu." : "Yeni kod gönderildi."} Önceki kod artık geçersiz.</span>
            )}
          </div>

          <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button type="submit" size="lg" disabled={verified || blocked || checking}>
              {verified || checking ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Doğrula ve giriş yap
            </Button>
            {resendIn > 0 && !blocked ? (
              <p className="text-sm text-muted tabular-nums">
                Yeni kodu <span className="font-semibold text-fg">{formatSeconds(resendIn)}</span> sonra isteyebilirsin
              </p>
            ) : (
              <Button variant={blocked ? "primary" : "ghost"} size={blocked ? "lg" : "md"} disabled={verified || sending} onClick={() => {
                setSending(true);
                void issueCode(step.phone, true).finally(() => setSending(false));
              }}>
                <RotateCw className="size-4" aria-hidden />
                Yeni kod gönder
              </Button>
            )}
          </div>
        </form>
      </div>
    );
  }

  const showValid = Boolean(normalized) && !phoneError;

  return (
    <form noValidate onSubmit={submitPhone} className="flex flex-col gap-7">
      {!noCode && <Stepper current={1} />}
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">Telefon numaran</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {noCode
            ? "Şifre yok, kod yok. Numaran tekliflerine ve taleplerine eklenir; seninle bu numaradan iletişime geçeriz."
            : sms
              ? "Şifre yok. Numarana SMS ile 6 haneli bir giriş kodu göndereceğiz."
              : "Şifre yok. Numarana tek kullanımlık bir kod gönderilir."}
        </p>
      </div>

      <Field label="Cep telefonu numaran" hint={phoneExample(dialCode)} error={phoneError}>
        {(props) => (
          <div className="flex gap-2">
            {!sms && (
            <select
              aria-label="Ülke kodu"
              value={dialCode}
              disabled={sending}
              onChange={(event) => {
                setDialCode(event.target.value);
                setPhoneError(undefined);
              }}
              className={inputClass(false, "w-auto shrink-0 cursor-pointer pr-2 text-lg tabular-nums")}
            >
              {dialCodes.map((dial) => (
                <option key={dial.code} value={dial.code}>
                  +{dial.code} {dial.label}
                </option>
              ))}
            </select>
            )}
            <div className="relative min-w-0 flex-1">
              <input
                {...props}
                type="tel"
                inputMode="tel"
                autoComplete={dialCode === DEFAULT_DIAL_CODE ? "tel-national" : "tel"}
                value={phoneInput}
                disabled={sending}
                onChange={(event) => {
                  setPhoneInput(event.target.value);
                  if (phoneError && normalizePhone(event.target.value, dialCode)) setPhoneError(undefined);
                }}
                onBlur={() => {
                  if (phoneInput && !normalizePhone(phoneInput, dialCode)) setPhoneError(phoneErrorText(dialCode));
                }}
                className={inputClass(Boolean(phoneError), cn("text-lg tabular-nums", showValid && "pr-10"))}
              />
              {showValid && (
                <Check className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-ok" aria-hidden />
              )}
            </div>
          </div>
        )}
      </Field>

      <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
        <Checkbox
          checked={termsAccepted}
          onChange={(checked) => {
            setTermsAccepted(checked);
            if (checked) setTermsError(undefined);
          }}
          error={termsError}
        >
          <Link href="/yasal/kullanim-kosullari/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            Kullanım koşullarını
          </Link>{" "}
          kabul ediyorum. <span className="text-subtle">(zorunlu)</span>
        </Checkbox>
        {!serverMode && (
          <Checkbox checked={marketing} onChange={setMarketing}>
            Kampanya ve duyurulardan SMS ile haberdar olmak istiyorum.{" "}
            <Link href="/yasal/ticari-ileti/" target="_blank" className="underline underline-offset-2">
              Ticari ileti izni
            </Link>{" "}
            <span className="text-subtle">(isteğe bağlı)</span>
          </Checkbox>
        )}
        <p className="text-[13px] leading-relaxed text-subtle">
          Telefon numaranı giriş ve teklif sürecinde seninle iletişim kurmak için işliyoruz. Ayrıntılar{" "}
          <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            KVKK aydınlatma metninde
          </Link>
          .
        </p>
      </div>

      {sms && captcha.widget}
      <div className="flex flex-col gap-4">
        <Button type="submit" size="lg" disabled={sending}>
          {sending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {noCode ? "Devam et" : sending ? (sms ? "Kod gönderiliyor…" : "Kod hazırlanıyor…") : "Doğrulama kodu gönder"}
        </Button>
        <p role="status" aria-live="polite" className="sr-only">
          {sending ? "Doğrulama kodu hazırlanıyor" : ""}
        </p>
        {sms ? (
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-subtle">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>SMS ile giriş şimdilik yalnızca Türkiye cep telefonu numaralarında çalışıyor. Kod birkaç saniye içinde gelir.</span>
          </p>
        ) : noCode ? (
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-subtle">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Numaran doğrulanmaz; doğru yazdığından emin ol. Tekliflerini bu tarayıcıdan ve teklif gönderince verilen
              takip bağlantısından görürsün.
            </span>
          </p>
        ) : (
        <p className="flex items-start gap-2 text-[13px] leading-relaxed text-subtle">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Demo sürüm: SMS gönderilmez, kod bir sonraki adımda ekranda gösterilir.{" "}
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setDialCode(DEFAULT_DIAL_CODE);
                setPhoneInput(formatTrPhone(DEMO_SELLER_PHONE));
                setPhoneError(undefined);
              }}
              className="font-semibold text-fg underline underline-offset-2"
            >
              Örnek tekliflerin olduğu demo numarasını kullan ({formatTrPhone(DEMO_SELLER_PHONE)})
            </button>
          </span>
        </p>
        )}
      </div>
    </form>
  );
};
