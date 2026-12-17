"use client";

import { KeyRound, LockKeyhole, Smartphone } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { adminChangePassword, adminLogin, adminLogout, adminVerifyCode } from "@/lib/admin-session";
import { errorText, type AdminUser } from "@/lib/api";
import { Logo, Mark } from "../brand";
import { Button, ButtonLink } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";

export const MIN_PASSWORD_LENGTH = 10;

const AuthLayout = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-dvh lg:grid-cols-2">
    <div aria-hidden className="dark hidden flex-col justify-between bg-canvas p-12 text-fg lg:flex">
      <Logo size="lg" tone="white" className="self-start" />
      <Mark tone="white" className="w-32 self-start" />
      <p className="text-xs text-subtle">Kurozen Gear · Yönetim paneli</p>
    </div>
    <main id="icerik" tabIndex={-1} className="flex items-center justify-center px-4 py-16 outline-none">
      <div className="w-full max-w-md">
        <Logo size="lg" className="lg:hidden" />
        {children}
      </div>
    </main>
  </div>
);

const FormError = ({ message }: { message: string }) =>
  message ? (
    <p
      role="alert"
      className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger"
    >
      {message}
    </p>
  ) : null;

/** Second step for accounts with two-step sign-in. */
const CodeStep = ({ onBack }: { onBack: () => void }) => {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [backup, setBackup] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      setError(backup ? "Yedek kodu yaz." : "Uygulamadaki 6 haneli kodu yaz.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await adminVerifyCode(code.trim());
    } catch (caught) {
      setError(errorText(caught));
      setCode("");
      if (/yeniden giriş/i.test(errorText(caught))) window.setTimeout(onBack, 1800);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight lg:mt-0">İki Adımlı Doğrulama</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        {backup
          ? "Kurulumda kaydettiğin yedek kodlardan birini yaz. Her kod bir kez çalışır."
          : "Doğrulama uygulamasında (Google Authenticator, Microsoft Authenticator vb.) Kurozen Gear için görünen 6 haneli kodu yaz."}
      </p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
        <FormError message={error} />
        <Field label={backup ? "Yedek kod" : "Doğrulama kodu"}>
          {(props) => (
            <input
              {...props}
              name="code"
              autoComplete="one-time-code"
              inputMode={backup ? "text" : "numeric"}
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
              maxLength={backup ? 11 : 6}
              value={code}
              onChange={(event) => setCode(backup ? event.target.value.toUpperCase() : event.target.value.replace(/\D/g, ""))}
              className={inputClass(false, "font-mono text-lg tracking-[0.3em]")}
            />
          )}
        </Field>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" size="lg" disabled={busy}>
            <Smartphone className="size-4" aria-hidden />
            {busy ? "Doğrulanıyor…" : "Doğrula ve gir"}
          </Button>
          <Button type="button" size="lg" variant="ghost" onClick={onBack}>
            Geri
          </Button>
        </div>
        <button
          type="button"
          onClick={() => {
            setBackup((current) => !current);
            setCode("");
            setError("");
          }}
          className="self-start text-sm font-semibold text-muted underline-offset-2 hover:text-fg hover:underline"
        >
          {backup ? "Uygulamadaki kodu kullan" : "Telefonum yanımda değil: yedek kod kullan"}
        </button>
        <p className="text-xs leading-relaxed text-subtle">
          Telefonunu ve yedek kodlarını kaybettiysen diğer yönetici Kullanıcılar sayfasından iki adımlı girişini sıfırlayabilir.
        </p>
      </form>
    </AuthLayout>
  );
};

export const AdminLogin = () => {
  const [step, setStep] = useState<"password" | "code">("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError("Kullanıcı adını ve şifreni yaz.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if ((await adminLogin(username.trim(), password)) === "code") {
        setPassword("");
        setStep("code");
      }
    } catch (caught) {
      setError(errorText(caught));
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  if (step === "code") return <CodeStep onBack={() => setStep("password")} />;

  return (
    <AuthLayout>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight lg:mt-0">Yönetim Paneli</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">Devam etmek için yönetici hesabınla giriş yap.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
        <FormError message={error} />
        <Field label="Kullanıcı adı">
          {(props) => (
            <input
              {...props}
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className={inputClass(false)}
            />
          )}
        </Field>
        <Field label="Şifre">
          {(props) => (
            <input
              {...props}
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass(false)}
            />
          )}
        </Field>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" size="lg" disabled={busy}>
            <LockKeyhole className="size-4" aria-hidden />
            {busy ? "Giriş yapılıyor…" : "Giriş yap"}
          </Button>
          <ButtonLink href="/" size="lg" variant="ghost">
            Siteye dön
          </ButtonLink>
        </div>
        <p className="text-xs leading-relaxed text-subtle">
          Şifreni unuttuysan diğer yöneticiden Kullanıcılar sayfasında sıfırlamasını iste. Arka arkaya hatalı
          denemelerde giriş 15 dakika kilitlenir.
        </p>
      </form>
    </AuthLayout>
  );
};

type PasswordErrors = Partial<Record<"current" | "next" | "repeat", string>>;

const validate = (current: string, next: string, repeat: string): PasswordErrors => {
  const errors: PasswordErrors = {};
  if (!current) errors.current = "Mevcut şifreni yaz.";
  if (next.length < MIN_PASSWORD_LENGTH) errors.next = `Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
  else if (next === current) errors.next = "Yeni şifre eskisinden farklı olmalı.";
  if (repeat !== next) errors.repeat = "Şifreler aynı değil.";
  return errors;
};

const PasswordForm = ({
  currentLabel,
  submitLabel,
  onDone,
  secondary,
}: {
  currentLabel: string;
  submitLabel: string;
  onDone: (user: AdminUser) => void;
  secondary?: ReactNode;
}) => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(current, next, repeat);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError("");
    try {
      onDone(await adminChangePassword(current, next));
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const fields = [
    { key: "current", label: currentLabel, value: current, set: setCurrent, auto: "current-password", hint: undefined },
    {
      key: "next",
      label: "Yeni şifre",
      value: next,
      set: setNext,
      auto: "new-password",
      hint: `En az ${MIN_PASSWORD_LENGTH} karakter. Başka yerde kullanmadığın bir şifre seç.`,
    },
    {
      key: "repeat",
      label: "Yeni şifre (tekrar)",
      value: repeat,
      set: setRepeat,
      auto: "new-password",
      hint: undefined,
    },
  ] as const;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <FormError message={error} />
      {fields.map((field) => (
        <Field key={field.key} label={field.label} hint={field.hint} error={errors[field.key]}>
          {(props) => (
            <input
              {...props}
              type="password"
              autoComplete={field.auto}
              value={field.value}
              onChange={(event) => {
                field.set(event.target.value);
                if (errors[field.key]) setErrors((old) => ({ ...old, [field.key]: undefined }));
              }}
              className={inputClass(Boolean(errors[field.key]))}
            />
          )}
        </Field>
      ))}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" size="lg" disabled={busy}>
          <KeyRound className="size-4" aria-hidden />
          {busy ? "Kaydediliyor…" : submitLabel}
        </Button>
        {secondary}
      </div>
    </form>
  );
};

/** Shown after signing in with a temporary password; the panel stays closed until it is replaced. */
export const AdminFirstPassword = ({ user }: { user: AdminUser }) => (
  <AuthLayout>
    <h1 className="mt-8 font-display text-3xl font-bold tracking-tight lg:mt-0">Kendi Şifreni Belirle</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted">
      Merhaba {user.displayName}. Bu hesap geçici bir şifreyle açıldı. Devam etmeden önce yalnızca senin bildiğin yeni
      bir şifre belirle.
    </p>
    <div className="mt-8">
      <PasswordForm
        currentLabel="Geçici şifre"
        submitLabel="Şifremi kaydet"
        onDone={() => undefined}
        secondary={
          <Button size="lg" variant="ghost" onClick={() => void adminLogout()}>
            Çıkış yap
          </Button>
        }
      />
    </div>
  </AuthLayout>
);

export const ChangePasswordDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const toast = useToast();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Şifremi değiştir"
      description="Şifreni değiştirince diğer cihazlardaki oturumların kapanır."
      size="sm"
    >
      {open && (
        <PasswordForm
          currentLabel="Mevcut şifre"
          submitLabel="Şifreyi değiştir"
          onDone={() => {
            toast("Şifren değiştirildi.");
            onClose();
          }}
          secondary={
            <Button size="lg" variant="ghost" onClick={onClose}>
              Vazgeç
            </Button>
          }
        />
      )}
    </Dialog>
  );
};
