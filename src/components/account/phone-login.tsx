"use client";

import { ArrowLeft, KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { setMarketingConsent, signIn, useSession } from "@/lib/client-store";
import { OTP_MAX_ATTEMPTS, OTP_RESEND_MS, requestDemoCode, verifyDemoCode } from "@/lib/otp";
import { DEMO_SELLER_PHONE } from "@/lib/seed";
import { formatTrPhone, maskPhone, normalizeTrPhone } from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { Checkbox, Field } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";

/** Only same-site relative paths are accepted as a post-login destination. */
const safeNext = (value: string | null) => (value && value.startsWith("/") && !value.startsWith("//") ? value : "/hesabim/");

type Step = { kind: "phone" } | { kind: "code"; phone: string; demoCode: string; issuedAt: number; expiresAt: number };

const useNow = (active: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
};

const formatSeconds = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

export const PhoneLogin = () => {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("sonra"));
  const { ready, session } = useSession();
  const [step, setStep] = useState<Step>({ kind: "phone" });
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState<string>();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState<string>();
  const [marketing, setMarketing] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [attemptsLeft, setAttemptsLeft] = useState(OTP_MAX_ATTEMPTS);
  const codeRef = useRef<HTMLInputElement>(null);
  const now = useNow(step.kind === "code");

  useEffect(() => {
    if (step.kind === "code") codeRef.current?.focus();
  }, [step]);

  if (!ready) return <LoadingBlock rows={2} />;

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

  const sendCode = (phone: string) => {
    const issued = requestDemoCode(phone);
    setStep({ kind: "code", phone, demoCode: issued.code, issuedAt: Date.now(), expiresAt: issued.expiresAt });
    setCode("");
    setCodeError(undefined);
    setAttemptsLeft(OTP_MAX_ATTEMPTS);
  };

  const submitPhone = (event: FormEvent) => {
    event.preventDefault();
    const phone = normalizeTrPhone(phoneInput);
    const phoneProblem = phone ? undefined : "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67.";
    const termsProblem = termsAccepted ? undefined : "Devam etmek için kullanım koşullarını kabul etmelisin.";
    setPhoneError(phoneProblem);
    setTermsError(termsProblem);
    if (!phone || termsProblem) return;
    sendCode(phone);
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    if (step.kind !== "code") return;
    if (!/^\d{6}$/.test(code)) {
      setCodeError("Kod 6 haneli olmalı.");
      return;
    }
    const result = verifyDemoCode(step.phone, code);
    if (result === "ok") {
      signIn(step.phone);
      if (marketing) setMarketingConsent(step.phone, true);
      router.replace(next);
      return;
    }
    if (result === "wrong") {
      const left = attemptsLeft - 1;
      setAttemptsLeft(left);
      setCodeError(`Kod hatalı. ${left} deneme hakkın kaldı.`);
    } else if (result === "expired") {
      setCodeError("Kodun süresi doldu. Yeni kod iste.");
    } else {
      setCodeError(result === "locked" ? "Çok fazla hatalı deneme yapıldı. Yeni kod iste." : "Geçerli bir kod yok. Yeni kod iste.");
    }
  };

  if (step.kind === "code") {
    const expiresIn = step.expiresAt - now;
    const resendIn = step.issuedAt + OTP_RESEND_MS - now;
    return (
      <div className="flex flex-col gap-6">
        <button
          type="button"
          onClick={() => setStep({ kind: "phone" })}
          className="inline-flex items-center gap-1.5 self-start text-sm text-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Numarayı değiştir
        </button>
        <div>
          <h2 className="font-display text-xl font-bold">Doğrulama kodunu gir</h2>
          <p className="mt-1.5 text-sm text-muted">
            {formatTrPhone(step.phone)} numarası için 6 haneli kod oluşturuldu.
          </p>
        </div>

        <div className="rounded-xl border-2 border-dashed border-warn bg-warn-soft p-4 text-warn" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" aria-hidden />
            Demo modu: SMS gönderilmedi
          </p>
          <p className="mt-1.5 text-sm leading-relaxed">
            Gerçek sürümde kod telefonuna SMS ile gelir. Demo için kodun:{" "}
            <span className="font-display text-base font-bold tracking-[0.3em] tabular-nums">{step.demoCode}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              setCode(step.demoCode);
              setCodeError(undefined);
            }}
            className="mt-2 text-sm font-semibold underline underline-offset-2"
          >
            Kodu otomatik doldur
          </button>
        </div>

        <form noValidate onSubmit={submitCode} className="flex flex-col gap-5">
          <Field
            label="Doğrulama kodu"
            hint={expiresIn > 0 ? `Kodun ${formatSeconds(expiresIn)} içinde geçerliliğini yitirir.` : "Kodun süresi doldu."}
            error={codeError}
          >
            {(props) => (
              <input
                {...props}
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  if (codeError) setCodeError(undefined);
                }}
                className={inputClass(Boolean(codeError), "max-w-56 font-display text-xl tracking-[0.4em] tabular-nums")}
              />
            )}
          </Field>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button type="submit" size="lg">
              Giriş yap
            </Button>
            <Button variant="ghost" disabled={resendIn > 0} onClick={() => sendCode(step.phone)}>
              {resendIn > 0 ? `Yeni kod (${formatSeconds(resendIn)})` : "Yeni kod gönder"}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submitPhone} className="flex flex-col gap-6">
      <Field label="Cep telefonu numaran" hint="Örnek: 0532 123 45 67" error={phoneError}>
        {(props) => (
          <input
            {...props}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={phoneInput}
            onChange={(event) => {
              setPhoneInput(event.target.value);
              if (phoneError && normalizeTrPhone(event.target.value)) setPhoneError(undefined);
            }}
            onBlur={() => {
              if (phoneInput && !normalizeTrPhone(phoneInput)) {
                setPhoneError("Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67.");
              }
            }}
            className={inputClass(Boolean(phoneError), "text-lg")}
          />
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
        <Checkbox checked={marketing} onChange={setMarketing}>
          Kampanya ve duyurulardan SMS ile haberdar olmak istiyorum.{" "}
          <Link href="/yasal/ticari-ileti/" target="_blank" className="underline underline-offset-2">
            Ticari ileti izni
          </Link>{" "}
          <span className="text-subtle">(isteğe bağlı)</span>
        </Checkbox>
        <p className="text-[13px] leading-relaxed text-subtle">
          Telefon numaranı giriş ve teklif sürecinde seninle iletişim kurmak için işliyoruz. Ayrıntılar{" "}
          <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            KVKK aydınlatma metninde
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Button type="submit" size="lg">
          Doğrulama kodu gönder
        </Button>
        <button
          type="button"
          onClick={() => {
            setPhoneInput(formatTrPhone(DEMO_SELLER_PHONE));
            setPhoneError(undefined);
          }}
          className="self-start text-sm text-muted underline underline-offset-2 hover:text-fg"
        >
          Örnek tekliflerin olduğu demo numarasını kullan ({formatTrPhone(DEMO_SELLER_PHONE)})
        </button>
      </div>
    </form>
  );
};
