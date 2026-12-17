"use client";

import { Bell, Loader2, LogOut, Mail, Pencil, Phone, ShieldCheck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiGet, apiPost, serverMode } from "@/lib/api";
import { signIn, type Account, type Session } from "@/lib/client-store";
import { saveDemoAccount } from "@/lib/demo-accounts";
import { formatDateTime } from "@/lib/labels";
import { useServerConfig } from "@/lib/server-config";
import { signOutWithTransition } from "@/lib/sign-out";
import { DEFAULT_DIAL_CODE, formatPhoneIntl, formatTrPhone, normalizePhone } from "@/lib/validation";
import { Button } from "../ui/button";
import { Checkbox, Field } from "../ui/field";
import { DeleteAccount } from "./delete-account";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { NewsletterSwitch } from "../blog/newsletter-switch";

type Profile = Account & { notify: boolean };

const Row = ({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) => (
  <div className="flex items-center gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-fg">
      <Icon className="size-4" aria-hidden />
    </span>
    <div className="min-w-0">
      <p className="text-xs text-subtle">{label}</p>
      <p className="truncate text-sm font-semibold">{value}</p>
    </div>
  </div>
);

/** Name and contact number; the e-mail is the account itself and stays as it is. */
const EditForm = ({ session, onDone }: { session: Session; onDone: () => void }) => {
  const toast = useToast();
  const [name, setName] = useState(session.name);
  const [phone, setPhone] = useState(session.phone.startsWith("+") ? session.phone : formatTrPhone(session.phone));
  const [errors, setErrors] = useState<{ name?: string; phone?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const compact = phone.replace(/[\s().-]/g, "");
    const normalized = normalizePhone(phone, DEFAULT_DIAL_CODE) ?? (/^\+[1-9]\d{6,14}$/.test(compact) ? compact : undefined);
    const found = {
      name: name.trim().length >= 3 && name.trim().includes(" ") ? undefined : "Adını ve soyadını yaz.",
      phone: normalized ? undefined : "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67.",
    };
    setErrors(found);
    if (found.name || found.phone || !normalized) return;
    const account: Account = { email: session.email, name: name.trim().replace(/\s+/g, " "), phone: normalized };
    if (!serverMode) {
      saveDemoAccount(account);
      signIn(account);
      toast("Bilgilerin güncellendi");
      onDone();
      return;
    }
    setSaving(true);
    apiPost<{ customer: Profile }>("customer/profile", { name: account.name, phone: account.phone })
      .then(({ customer }) => {
        signIn(customer);
        toast("Bilgilerin güncellendi");
        onDone();
      })
      .catch((error) => setErrors({ form: error instanceof ApiError ? error.message : "Kaydedilemedi. Bağlantını kontrol edip tekrar dene." }))
      .finally(() => setSaving(false));
  };

  return (
    <form noValidate onSubmit={submit} className="mt-4 flex flex-col gap-4">
      <Field label="Ad soyad" error={errors.name}>
        {(props) => <input {...props} autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className={inputClass(Boolean(errors.name))} />}
      </Field>
      <Field label="Cep telefonu" hint="Yalnızca seninle iletişim için; numarana kod ya da reklam gönderilmez." error={errors.phone}>
        {(props) => (
          <input {...props} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass(Boolean(errors.phone), "tabular-nums")} />
        )}
      </Field>
      {errors.form && <Notice tone="danger">{errors.form}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Kaydet
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={onDone}>
          Vazgeç
        </Button>
      </div>
    </form>
  );
};

/** E-mail news about the customer's own records (live site, when customer e-mail is on). */
const NotifySwitch = ({ session }: { session: Session }) => {
  const toast = useToast();
  const [notify, setNotify] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    void apiGet<{ customer: Profile | null }>("customer/me")
      .catch(() => null)
      .then((answer) => live && setNotify(answer?.customer?.notify ?? true));
    return () => {
      live = false;
    };
  }, []);

  return (
    <section aria-labelledby="bildirimler" className="rounded-2xl border border-line p-5 sm:p-6">
      <h2 id="bildirimler" className="eyebrow flex items-center gap-2">
        <Bell className="size-3.5" aria-hidden />
        E-Posta Bildirimleri
      </h2>
      <div className="mt-4">
        <Checkbox
          checked={notify ?? true}
          onChange={(next) => {
            if (notify === null || saving) return;
            setSaving(true);
            setNotify(next);
            apiPost<{ customer: Profile }>("customer/profile", { name: session.name, phone: session.phone, notify: next })
              .then(({ customer }) => {
                setNotify(customer.notify);
                toast(customer.notify ? "E-posta bildirimleri açıldı" : "E-posta bildirimleri kapatıldı");
              })
              .catch(() => {
                setNotify(!next);
                toast("Kaydedilemedi. Tekrar dene.");
              })
              .finally(() => setSaving(false));
          }}
        >
          Tekliflerim, taleplerim ve ilgilendiğim ilanlarla ilgili gelişmeleri e-postayla bildir
        </Checkbox>
        <p className="mt-3 pl-8 text-xs leading-relaxed text-subtle">
          Bildirimler {session.email} adresine gider. Reklam ya da kampanya e-postası göndermeyiz; giriş kodları her zaman gelir. Blog bülteni ayrı bir izindir.
        </p>
      </div>
    </section>
  );
};

export const AccountProfile = ({ session }: { session: Session }) => {
  const router = useRouter();
  const toast = useToast();
  const config = useServerConfig();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);

  return (
    <aside id="profil" aria-labelledby="profil-baslik" className="flex scroll-mt-32 flex-col gap-6 lg:sticky lg:top-24">
      <section className="rounded-2xl border border-line p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="profil-baslik" className="eyebrow">
            Profil
          </h2>
          {!editing && (
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" aria-hidden />
              Düzenle
            </Button>
          )}
        </div>
        {editing ? (
          <EditForm session={session} onDone={() => setEditing(false)} />
        ) : (
          <div className="mt-4 flex flex-col gap-3.5">
            <Row icon={UserRound} label="Ad soyad" value={session.name} />
            <Row icon={Mail} label="E-posta" value={session.email} />
            <Row icon={Phone} label="Telefon" value={formatPhoneIntl(session.phone)} />
          </div>
        )}
        <p className="mt-4 text-xs text-subtle">Bu cihazda oturum açıldı: {formatDateTime(session.since)}</p>
        <div className="mt-4 flex gap-3 rounded-lg bg-surface p-3.5 text-[13px] leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
          <p>
            E-posta adresin kayıt olurken gelen kodla doğrulandı. Tekliflerin ve taleplerin hesabına bağlıdır; hangi cihazdan
            giriş yaparsan yap burada görünür. Telefon numaran yalnızca seninle iletişim kurmamız içindir.
            {!serverMode && " Demo sürümde hesap yalnızca bu tarayıcıda tutulur."}
          </p>
        </div>
        <Button
          variant="secondary"
          className="mt-5 w-full"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            void signOutWithTransition((href) => router.push(href), toast);
          }}
        >
          <LogOut className="size-4" aria-hidden />
          Çıkış yap
        </Button>
        {serverMode && <DeleteAccount email={session.email} />}
      </section>
      {serverMode && config?.mail === true && <NotifySwitch session={session} />}
      {serverMode && config?.mail === true && <NewsletterSwitch session={session} />}
    </aside>
  );
};
