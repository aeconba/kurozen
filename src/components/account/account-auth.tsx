"use client";

import { ArrowLeft, Check, CircleAlert, KeyRound, Loader2, Phone, RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { signIn, useSession, type Account } from "@/lib/client-store";
import { ApiError, apiPost, serverMode } from "@/lib/api";
import { DEMO_ACCOUNT, findDemoAccount, saveDemoAccount } from "@/lib/demo-accounts";
import { OTP_MAX_ATTEMPTS, OTP_RESEND_MS, requestDemoCode, verifyDemoCode } from "@/lib/otp";
import { useServerConfig } from "@/lib/server-config";
import { refreshServerDb } from "@/lib/server-db";
import { runAuthTransition } from "@/lib/splash";
import { DEFAULT_DIAL_CODE, dialCodes, normalizePhone } from "@/lib/validation";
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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normalizeEmail = (value: string) => value.trim().toLowerCase();
const emailError = (value: string) => (EMAIL_PATTERN.test(normalizeEmail(value)) && value.trim().length <= 190 ? undefined : "Geçerli bir e-posta adresi yaz, örneğin ad@ornek.com.");
const nameError = (value: string) => (value.trim().length >= 3 && value.trim().includes(" ") ? undefined : "Adını ve soyadını yaz.");
const phoneErrorText = (dialCode: string) =>
  dialCode === DEFAULT_DIAL_CODE ? "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67." : "Numarayı ülke kodu olmadan, 6–12 rakam olarak yaz.";

/** Short pause so the "sending" state is visible in the demo, where nothing is really sent. */
const DEMO_SEND_DELAY_MS = 500;

type Purpose = "register" | "login";
/** demoCode is empty on the live site, where the code travels by e-mail and never reaches the page. */
type CodeStep = {
  email: string;
  purpose: Purpose;
  demoCode: string;
  issuedAt: number;
  expiresAt: number;
  resendMs: number;
  resent: boolean;
  /** DEMO sign-up: the account to keep in this browser once the code is right. */
  demoAccount?: Account;
};
type VerifyAnswer = { result: "ok" | "wrong" | "expired" | "locked" | "none" | "missing"; attemptsLeft?: number; customer?: Account };
type SendAnswer = { status: "sent"; expiresIn: number; resendIn: number; attempts: number };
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

const Stepper = ({ current, first }: { current: 1 | 2; first: string }) => (
  <ol aria-label="Adımlar" className="grid grid-cols-2 gap-3">
    {[first, "Doğrulama"].map((label, index) => {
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

/** Shown instead of the forms when the visitor is already signed in. */
const SignedIn = ({ next }: { next: string }) => {
  const { session } = useSession();
  return (
    <div className="flex flex-col gap-5">
      <Notice tone="ok" title="Zaten giriş yaptın">
        {session?.email} hesabıyla giriş yapılmış.
      </Notice>
      <div className="flex flex-col gap-3 sm:flex-row">
        <ButtonLink href={next}>Devam et</ButtonLink>
        <ButtonLink href="/hesabim/" variant="secondary">
          Hesabım
        </ButtonLink>
      </div>
    </div>
  );
};

/** The live site cannot make accounts without e-mail settings. */
const AccountsOff = () => (
  <Notice tone="warn" title="Hesap sistemi şu an kapalı">
    Giriş ve kayıt için e-posta ayarlarının yapılması gerekiyor. Bu sırada ilanlara ilgi bildirimini ve parça talebini
    hesapsız bırakabilirsin.
  </Notice>
);

/**
 * The code step shared by sign-up and sign-in: 6 digits, a countdown, the tries left and a new code once the
 * resend pause is over.
 */
const CodeForm = ({
  step,
  onBack,
  onResend,
  onVerified,
  stepLabel,
}: {
  step: CodeStep;
  onBack: () => void;
  onResend: () => Promise<boolean>;
  onVerified: (account: Account) => void;
  stepLabel: string;
}) => {
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<CodeProblem>();
  const [attemptsLeft, setAttemptsLeft] = useState(OTP_MAX_ATTEMPTS);
  const [checking, setChecking] = useState(false);
  const [verified, setVerified] = useState(false);
  const [sending, setSending] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const now = useNow(true);

  useEffect(() => {
    codeRef.current?.focus();
    setCode("");
    setProblem(undefined);
    setAttemptsLeft(OTP_MAX_ATTEMPTS);
  }, [step]);

  const showAnswer = ({ result, attemptsLeft: left }: VerifyAnswer) => {
    if (result === "wrong") {
      const remaining = left ?? attemptsLeft - 1;
      setAttemptsLeft(remaining);
      setProblem({ message: `Kod hatalı. ${remaining} deneme hakkın kaldı.`, needsNewCode: false });
    } else if (result === "expired") {
      setProblem({ message: "Kodun süresi doldu. Yeni kod iste.", needsNewCode: true });
    } else if (result === "locked") {
      setAttemptsLeft(0);
      setProblem({ message: "Çok fazla hatalı deneme yapıldı. Güvenliğin için bu kod iptal edildi; yeni kod iste.", needsNewCode: true });
    } else {
      setProblem({ message: "Geçerli bir kod yok. Yeni kod iste.", needsNewCode: true });
    }
  };

  const finish = (account: Account) => {
    setVerified(true);
    setProblem(undefined);
    onVerified(account);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (verified || checking) return;
    if (!/^\d{6}$/.test(code)) {
      setProblem({ message: "Kod 6 haneli olmalı.", needsNewCode: false });
      return;
    }
    if (!serverMode) {
      const result = verifyDemoCode(step.email, code);
      const account = result === "ok" ? (findDemoAccount(step.email) ?? step.demoAccount ?? null) : null;
      if (account && step.demoAccount && !findDemoAccount(step.email)) saveDemoAccount(step.demoAccount);
      if (account) finish(account);
      else showAnswer({ result: result === "ok" ? "none" : result });
      return;
    }
    setChecking(true);
    apiPost<VerifyAnswer>("customer/verify", { email: step.email, code })
      .then((answer) => (answer.result === "ok" && answer.customer ? finish(answer.customer) : showAnswer(answer)))
      .catch((error) => setProblem({ message: error instanceof ApiError ? error.message : "Kod doğrulanamadı. Bağlantını kontrol edip tekrar dene.", needsNewCode: false }))
      .finally(() => setChecking(false));
  };

  const expiresIn = step.expiresAt - now;
  const resendIn = step.issuedAt + step.resendMs - now;
  const expired = expiresIn <= 0;
  const blocked = expired || Boolean(problem?.needsNewCode);
  const hint = expired ? undefined : `${formatSeconds(expiresIn)} içinde geçerliliğini yitirir · ${attemptsLeft} deneme hakkın var`;

  return (
    <div className="flex flex-col gap-7">
      <Stepper current={2} first={stepLabel} />
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">Kodu gir</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {step.demoCode ? (
            <>
              <span className="font-semibold text-fg">{step.email}</span> için 6 haneli kod oluşturuldu.
            </>
          ) : step.purpose === "register" ? (
            <>
              <span className="font-semibold text-fg">{step.email}</span> adresine 6 haneli bir kod gönderdik. Gelen kutunu
              (gerekirse spam klasörünü) kontrol et.
            </>
          ) : (
            <>
              <span className="font-semibold text-fg">{step.email}</span> adresine bir e-posta gönderdik. Hesabın varsa içinde 6
              haneli giriş kodun var; yoksa kayıt bağlantısı.
            </>
          )}{" "}
          <button
            type="button"
            disabled={verified}
            onClick={onBack}
            className="inline-flex items-center gap-1 font-semibold text-fg underline underline-offset-2 disabled:opacity-50"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            E-postayı değiştir
          </button>
        </p>
      </div>

      {step.demoCode && (
        <div className="rounded-xl border-2 border-dashed border-warn bg-warn-soft p-4 text-warn">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" aria-hidden />
            Demo modu: e-posta gönderilmedi
          </p>
          <p className="mt-1.5 text-sm leading-relaxed">
            Gerçek sürümde kod e-posta adresine gelir. Bu demoda kod yalnızca burada görünür:{" "}
            <span className="font-display text-base font-bold tracking-[0.3em] tabular-nums">{step.demoCode}</span>
          </p>
          <button
            type="button"
            disabled={verified || blocked}
            onClick={() => {
              setCode(step.demoCode);
              setProblem(undefined);
            }}
            className="mt-2 text-sm font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-60"
          >
            Kodu otomatik doldur
          </button>
        </div>
      )}

      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Doğrulama kodu" hint={hint} error={problem?.message ?? (expired ? "Kodun süresi doldu. Yeni kod iste." : undefined)}>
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
                if (problem && !problem.needsNewCode) setProblem(undefined);
              }}
              className={inputClass(Boolean(problem) || expired, cn("h-14 max-w-64 text-center font-display text-2xl tracking-[0.45em] tabular-nums", verified && "border-ok"))}
            />
          )}
        </Field>

        <div role="status" aria-live="polite" className="min-h-5 text-sm">
          {verified && (
            <span className="inline-flex items-center gap-2 font-semibold text-ok">
              <Check className="size-4" aria-hidden />
              E-postan doğrulandı, giriş yapılıyor…
            </span>
          )}
          {!verified && step.resent && !problem && !expired && (
            <span className="text-muted">{step.demoCode ? "Yeni kod oluşturuldu." : "Yeni kod gönderildi."} Önceki kod artık geçersiz.</span>
          )}
        </div>

        <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Button type="submit" size="lg" disabled={verified || blocked || checking}>
            {verified || checking ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {step.purpose === "register" ? "Doğrula ve hesabı aç" : "Doğrula ve giriş yap"}
          </Button>
          {resendIn > 0 && !blocked ? (
            <p className="text-sm text-muted tabular-nums">
              Yeni kodu <span className="font-semibold text-fg">{formatSeconds(resendIn)}</span> sonra isteyebilirsin
            </p>
          ) : (
            <Button
              variant={blocked ? "primary" : "ghost"}
              size={blocked ? "lg" : "md"}
              disabled={verified || sending}
              onClick={() => {
                setSending(true);
                void onResend()
                  .then((ok) => {
                    if (!ok) setProblem({ message: "Yeni kod gönderilemedi. Biraz sonra tekrar dene.", needsNewCode: true });
                  })
                  .finally(() => setSending(false));
              }}
            >
              <RotateCw className="size-4" aria-hidden />
              Yeni kod gönder
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};

/** Sign-up and sign-in share the code step, the signed-in check and what happens after a correct code. */
const useAuthFlow = (stepLabel: string) => {
  const router = useRouter();
  const toast = useToast();
  const next = safeNext(useSearchParams().get("sonra"));
  const { ready, session } = useSession();
  const config = useServerConfig();
  const captcha = useTurnstile();
  const [step, setStep] = useState<CodeStep | null>(null);

  /** Asks for a code: the server mails it; the demo shows it on screen. Returns an error text, or null. */
  const send = async (
    route: "customer/register" | "customer/login",
    body: Record<string, unknown>,
    purpose: Purpose,
    resent: boolean,
    demoAccount?: Account,
  ): Promise<string | null> => {
    const email = String(body.email);
    if (!serverMode) {
      await new Promise((done) => window.setTimeout(done, DEMO_SEND_DELAY_MS));
      const issued = requestDemoCode(email);
      setStep({ email, purpose, demoCode: issued.code, issuedAt: Date.now(), expiresAt: issued.expiresAt, resendMs: OTP_RESEND_MS, resent, demoAccount });
      return null;
    }
    try {
      const turnstile = await captcha.token();
      captcha.reset();
      const sent = await apiPost<SendAnswer>(route, { ...body, turnstile });
      const issuedAt = Date.now();
      setStep({ email, purpose, demoCode: "", issuedAt, expiresAt: issuedAt + sent.expiresIn * 1000, resendMs: sent.resendIn * 1000, resent });
      return null;
    } catch (error) {
      return error instanceof ApiError ? error.message : "Kod gönderilemedi. Bağlantını kontrol edip tekrar dene.";
    }
  };

  const onVerified = (account: Account, welcome: string) => {
    void runAuthTransition(welcome, () => {
      signIn(account);
      // The account's records are on the server: load them for this device.
      if (serverMode) void refreshServerDb(true);
      toast(welcome);
      router.replace(next);
    });
  };

  const waiting = !ready || (serverMode && config === null);
  const gate: ReactNode = waiting ? (
    <LoadingBlock rows={2} />
  ) : session && !step ? (
    <SignedIn next={next} />
  ) : serverMode && config?.accounts !== true ? (
    <AccountsOff />
  ) : null;

  const codeForm = (resend: () => Promise<boolean>, welcome: string) =>
    step && <CodeForm step={step} stepLabel={stepLabel} onBack={() => setStep(null)} onResend={resend} onVerified={(account) => onVerified(account, welcome)} />;

  return { gate, step, send, codeForm, captcha, next };
};

const SwitchLink = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;

/** /giris/: the e-mail address only; the code goes to it. */
export const LoginForm = () => {
  const { gate, step, send, codeForm, captcha, next } = useAuthFlow("E-posta");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  if (gate) return gate;
  const nextQuery = next === "/hesabim/" ? "" : `?sonra=${encodeURIComponent(next)}`;

  const request = async (address: string, resent: boolean) => {
    if (!serverMode && !findDemoAccount(address)) {
      return "Bu e-postayla kayıtlı bir hesap yok (demo). Önce kayıt ol ya da demo hesabını kullan.";
    }
    return send("customer/login", { email: address }, "login", resent);
  };

  if (step) return codeForm(async () => (await request(step.email, true)) === null, "Giriş yapıldı");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const problem = emailError(email);
    setError(problem);
    if (problem) return;
    setSending(true);
    void request(normalizeEmail(email), false)
      .then((message) => setError(message ?? undefined))
      .finally(() => setSending(false));
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-7">
      <Stepper current={1} first="E-posta" />
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">E-posta adresin</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">Şifre yok. Kayıtlı e-posta adresine 6 haneli bir giriş kodu göndereceğiz.</p>
      </div>
      <Field label="E-posta adresin" error={error}>
        {(props) => (
          <input
            {...props}
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={190}
            value={email}
            disabled={sending}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error && !emailError(event.target.value)) setError(undefined);
            }}
            onBlur={() => email && setError(emailError(email))}
            className={inputClass(Boolean(error), "text-lg")}
          />
        )}
      </Field>
      {serverMode && captcha.widget}
      <div className="flex flex-col gap-4">
        <Button type="submit" size="lg" disabled={sending}>
          {sending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {sending ? "Kod gönderiliyor…" : "Giriş kodu gönder"}
        </Button>
        <SwitchLink>
          Hesabın yok mu?{" "}
          <Link href={`/kayit/${nextQuery}`} className="font-semibold text-fg underline underline-offset-2">
            Kayıt ol
          </Link>
        </SwitchLink>
        {!serverMode && (
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-subtle">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Demo sürüm: e-posta gönderilmez, kod bir sonraki adımda ekranda gösterilir.{" "}
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  setEmail(DEMO_ACCOUNT.email);
                  setError(undefined);
                }}
                className="font-semibold text-fg underline underline-offset-2"
              >
                Örnek tekliflerin olduğu demo hesabını kullan ({DEMO_ACCOUNT.email})
              </button>
            </span>
          </p>
        )}
      </div>
    </form>
  );
};

/** /kayit/: name, e-mail and the contact number (asked only here), then the code. */
export const RegisterForm = () => {
  const { gate, step, send, codeForm, captcha, next } = useAuthFlow("Bilgiler");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dialCode, setDialCode] = useState<string>(DEFAULT_DIAL_CODE);
  const [phone, setPhone] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string; terms?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  if (gate) return gate;
  const nextQuery = next === "/hesabim/" ? "" : `?sonra=${encodeURIComponent(next)}`;
  const normalizedPhone = normalizePhone(phone, dialCode);

  const request = async (account: Account, resent: boolean) => {
    if (!serverMode) {
      // The demo keeps the account in this browser; an address that already has one simply signs in, as on the live site.
      const existing = findDemoAccount(account.email);
      return send("customer/register", account, existing ? "login" : "register", resent, existing ? undefined : account);
    }
    return send("customer/register", { ...account, terms: true }, "register", resent);
  };

  if (step) {
    return codeForm(async () => (await request({ email: step.email, name: name.trim(), phone: normalizedPhone ?? "" }, true)) === null, "Hesabın açıldı");
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const found = {
      name: nameError(name),
      email: emailError(email),
      phone: normalizedPhone ? undefined : phoneErrorText(dialCode),
      terms: terms ? undefined : "Devam etmek için kullanım koşullarını kabul etmelisin.",
    };
    setErrors(found);
    if (found.name || found.email || found.phone || found.terms || !normalizedPhone) return;
    setSending(true);
    void request({ name: name.trim().replace(/\s+/g, " "), email: normalizeEmail(email), phone: normalizedPhone }, false)
      .then((message) => setErrors(message ? { form: message } : {}))
      .finally(() => setSending(false));
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-7">
      <Stepper current={1} first="Bilgiler" />
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">Hesap oluştur</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">Şifre yok. E-posta adresine 6 haneli bir doğrulama kodu göndereceğiz; kod tutunca hesabın açılır.</p>
      </div>

      <Field label="Ad soyad" error={errors.name}>
        {(props) => (
          <input
            {...props}
            autoComplete="name"
            maxLength={80}
            value={name}
            disabled={sending}
            onChange={(event) => {
              setName(event.target.value);
              if (errors.name && !nameError(event.target.value)) setErrors({ ...errors, name: undefined });
            }}
            onBlur={() => name && setErrors({ ...errors, name: nameError(name) })}
            className={inputClass(Boolean(errors.name))}
          />
        )}
      </Field>

      <Field label="E-posta adresin" hint="Giriş kodları ve tekliflerinle ilgili bildirimler buraya gelir." error={errors.email}>
        {(props) => (
          <input
            {...props}
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={190}
            value={email}
            disabled={sending}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email && !emailError(event.target.value)) setErrors({ ...errors, email: undefined });
            }}
            onBlur={() => email && setErrors({ ...errors, email: emailError(email) })}
            className={inputClass(Boolean(errors.email))}
          />
        )}
      </Field>

      <div className="flex flex-col gap-3">
        <Field label="Cep telefonu numaran" hint={dialCode === DEFAULT_DIAL_CODE ? "Örnek: 0532 123 45 67" : "Ülke kodu olmadan yaz."} error={errors.phone}>
          {(props) => (
            <div className="flex gap-2">
              <select
                aria-label="Ülke kodu"
                value={dialCode}
                disabled={sending}
                onChange={(event) => {
                  setDialCode(event.target.value);
                  setErrors({ ...errors, phone: undefined });
                }}
                className={inputClass(false, "w-auto shrink-0 cursor-pointer pr-2 tabular-nums")}
              >
                {dialCodes.map((dial) => (
                  <option key={dial.code} value={dial.code}>
                    +{dial.code} {dial.label}
                  </option>
                ))}
              </select>
              <input
                {...props}
                type="tel"
                inputMode="tel"
                autoComplete={dialCode === DEFAULT_DIAL_CODE ? "tel-national" : "tel"}
                value={phone}
                disabled={sending}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (errors.phone && normalizePhone(event.target.value, dialCode)) setErrors({ ...errors, phone: undefined });
                }}
                onBlur={() => phone && !normalizePhone(phone, dialCode) && setErrors({ ...errors, phone: phoneErrorText(dialCode) })}
                className={inputClass(Boolean(errors.phone), "min-w-0 flex-1 tabular-nums")}
              />
            </div>
          )}
        </Field>
        <p className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3.5 text-[13px] leading-relaxed text-muted">
          <Phone className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
          <span>
            <span className="font-semibold text-fg">Numarana kod, reklam ya da kampanya mesajı gönderilmez.</span> Yalnızca ilanlar
            ve tekliflerin için seninle telefonla ya da WhatsApp&apos;tan iletişime geçmek için kullanılır.
          </span>
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
        <Checkbox
          checked={terms}
          onChange={(checked) => {
            setTerms(checked);
            if (checked) setErrors({ ...errors, terms: undefined });
          }}
          error={errors.terms}
        >
          <Link href="/yasal/kullanim-kosullari/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            Kullanım koşullarını
          </Link>{" "}
          kabul ediyorum. <span className="text-subtle">(zorunlu)</span>
        </Checkbox>
        <p className="text-[13px] leading-relaxed text-subtle">
          Adını, e-posta adresini ve telefon numaranı hesabını açmak ve teklif sürecinde seninle iletişim kurmak için işliyoruz.
          Ayrıntılar{" "}
          <Link href="/yasal/kvkk-aydinlatma/" target="_blank" className="font-semibold text-fg underline underline-offset-2">
            KVKK aydınlatma metninde
          </Link>
          .
        </p>
      </div>

      {serverMode && captcha.widget}
      {errors.form && <Notice tone="danger">{errors.form}</Notice>}
      <div className="flex flex-col gap-4">
        <Button type="submit" size="lg" disabled={sending}>
          {sending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {sending ? "Kod gönderiliyor…" : "Doğrulama kodu gönder"}
        </Button>
        <SwitchLink>
          Zaten hesabın var mı?{" "}
          <Link href={`/giris/${nextQuery}`} className="font-semibold text-fg underline underline-offset-2">
            Giriş yap
          </Link>
        </SwitchLink>
        {!serverMode && (
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-subtle">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Demo sürüm: e-posta gönderilmez, kod bir sonraki adımda ekranda gösterilir. Hesap yalnızca bu tarayıcıda tutulur.</span>
          </p>
        )}
      </div>
    </form>
  );
};
