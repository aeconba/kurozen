"use client";

import { Check, Copy, Download, History, RefreshCw, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { setAdminUser, useAdminSession } from "@/lib/admin-session";
import { apiGet, apiPost, errorText, serverMode, type AdminUser } from "@/lib/api";
import { formatDateTime } from "@/lib/labels";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { Panel } from "./admin-ui";

/* ------------------------------ Two-step sign-in ------------------------- */

type Setup = { secret: string; uri: string; qr: string };

const BackupCodes = ({ codes, onDone }: { codes: string[]; onDone: () => void }) => {
  const toast = useToast();
  const text = `Kurozen Gear yönetim paneli – yedek kodlar\nHer kod bir kez çalışır. Güvenli bir yerde sakla.\n\n${codes.join("\n")}\n`;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-muted">
        Telefonuna ulaşamazsan bu kodlarla girebilirsin. Her kod bir kez çalışır.{" "}
        <strong className="font-semibold text-fg">Bir daha gösterilmeyecek</strong>; şimdi kopyala ya da indir ve güvenli bir yerde sakla.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg bg-surface p-4 font-mono text-sm tabular-nums">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => toast("Yedek kodlar kopyalandı"));
          }}
        >
          <Copy className="size-4" aria-hidden />
          Kopyala
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
            const link = Object.assign(document.createElement("a"), { href: url, download: "kurozen-yedek-kodlar.txt" });
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download className="size-4" aria-hidden />
          İndir
        </Button>
        <Button size="sm" onClick={onDone}>
          <Check className="size-4" aria-hidden />
          Kaydettim
        </Button>
      </div>
    </div>
  );
};

const TwoFactorPanel = ({ user }: { user: AdminUser }) => {
  const toast = useToast();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [password, setPassword] = useState("");

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await apiPost<{ secret: string; uri: string }>("auth/2fa/setup", {});
      const { toDataURL } = await import("qrcode");
      const qr = await toDataURL(result.uri, { margin: 1, width: 220, errorCorrectionLevel: "M" });
      setSetup({ ...result, qr });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Uygulamadaki 6 haneli kodu yaz.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await apiPost<{ user: AdminUser; backupCodes: string[] }>("auth/2fa/enable", { code });
      setCodes(result.backupCodes);
      setSetup(null);
      setCode("");
      setAdminUser(result.user);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const disable = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiPost<{ user: AdminUser }>("auth/2fa/disable", { password });
      setAdminUser(result.user);
      setDisabling(false);
      setPassword("");
      toast("İki adımlı giriş kapatıldı");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="İki adımlı giriş"
      action={user.twoFactor ? <Badge tone="ok">Açık</Badge> : <Badge tone="warn">Kapalı</Badge>}
    >
      <div className="flex flex-col gap-4 p-5">
        {codes ? (
          <BackupCodes
            codes={codes}
            onDone={() => {
              setCodes(null);
              toast("İki adımlı giriş açık");
            }}
          />
        ) : setup ? (
          <form onSubmit={confirm} className="flex flex-col gap-4" noValidate>
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
              <li>Telefonuna Google Authenticator, Microsoft Authenticator ya da benzeri bir doğrulama uygulaması kur.</li>
              <li>Uygulamada &ldquo;QR kod tara&rdquo; ile aşağıdaki kodu okut (telefondaysan anahtarı elle gir).</li>
              <li>Uygulamanın gösterdiği 6 haneli kodu yazıp onayla.</li>
            </ol>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <img src={setup.qr} alt="Doğrulama uygulaması için QR kod" width={180} height={180} className="rounded-lg border border-line bg-white p-1" />
              <div className="min-w-0 text-sm">
                <p className="text-xs text-subtle">Elle girmek için anahtar</p>
                <p className="mt-1 break-all font-mono text-sm font-semibold tracking-wider">{setup.secret}</p>
                <a href={setup.uri} className="mt-2 inline-block text-xs font-semibold underline underline-offset-2 sm:hidden">
                  Bu telefondaki uygulamada aç
                </a>
              </div>
            </div>
            <Field label="Uygulamadaki kod" error={error}>
              {(props) => (
                <input
                  {...props}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                  className={inputClass(Boolean(error), "max-w-48 font-mono text-lg tracking-[0.3em]")}
                />
              )}
            </Field>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? "Kontrol ediliyor…" : "Onayla ve aç"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setSetup(null)}>
                Vazgeç
              </Button>
            </div>
          </form>
        ) : user.twoFactor ? (
          <>
            <p className="flex gap-2 text-sm leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
              Girişte şifrenin yanında telefonundaki uygulamanın kodu da isteniyor. Şifren ele geçse bile hesabına girilemez.
            </p>
            <Button variant="ghost" className="self-start -ml-3" onClick={() => setDisabling(true)}>
              <ShieldOff className="size-4" aria-hidden />
              İki adımlı girişi kapat
            </Button>
          </>
        ) : (
          <>
            <p className="flex gap-2 text-sm leading-relaxed text-muted">
              <Smartphone className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
              Girişte şifrenin yanında telefonundaki doğrulama uygulamasının kodu istenir. Panelde müşteri bilgileri olduğu için
              açmanı öneririz; SMS gerekmez, internetsiz de çalışır.
            </p>
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button className="self-start" disabled={busy} onClick={() => void start()}>
              {busy ? "Hazırlanıyor…" : "İki adımlı girişi kur"}
            </Button>
          </>
        )}
      </div>
      <Dialog open={disabling} onClose={() => setDisabling(false)} title="İki adımlı girişi kapat" size="sm">
        <form onSubmit={disable} className="flex flex-col gap-4" noValidate>
          <p className="text-sm leading-relaxed text-muted">Onaylamak için şifreni yaz. Yedek kodların da geçersiz olur.</p>
          <Field label="Şifren" error={error}>
            {(props) => (
              <input
                {...props}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass(Boolean(error))}
              />
            )}
          </Field>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setDisabling(false)}>
              Vazgeç
            </Button>
            <Button type="submit" variant="danger" disabled={busy || !password}>
              Kapat
            </Button>
          </div>
        </form>
      </Dialog>
    </Panel>
  );
};

/* --------------------------------- Backup -------------------------------- */

const BackupPanel = () => {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const download = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { backup } = await apiPost<{ backup: unknown }>("admin/backup", { password });
      const day = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: `kurozen-yedek-${day}.json` });
      link.click();
      URL.revokeObjectURL(url);
      setOpen(false);
      setPassword("");
      toast("Yedek indirildi");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Veri yedeği">
      <div className="flex flex-col gap-3 p-5">
        <p className="text-sm leading-relaxed text-muted">
          İlanları, teklifleri, parça taleplerini ve ilgi bildirimlerini tek bir dosya (JSON) olarak indirir. Fotoğraflar dahil
          değildir; tam yedek için cPanel yedeklemesini de açık tut. Dosya müşteri telefonları içerir: güvenli bir yerde sakla,
          paylaşma. Her indirme işlem geçmişine yazılır.
        </p>
        <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
          <Download className="size-4" aria-hidden />
          Yedeği indir
        </Button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Yedeği indir" size="sm">
        <form onSubmit={download} className="flex flex-col gap-4" noValidate>
          <p className="text-sm leading-relaxed text-muted">Kişisel veri içerdiği için şifreni bir kez daha yaz.</p>
          <Field label="Şifren" error={error}>
            {(props) => (
              <input
                {...props}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass(Boolean(error))}
              />
            )}
          </Field>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? "Hazırlanıyor…" : "İndir"}
            </Button>
          </div>
        </form>
      </Dialog>
    </Panel>
  );
};

/* ------------------------------- Activity log ---------------------------- */

type AuditEntry = { id: number; user: string | null; action: string; target: string; detail: string; at: string };

const actionLabel: Record<string, string> = {
  giris: "Giriş yaptı",
  "kayit-ekle": "Ekledi",
  "kayit-guncelle": "Güncelledi",
  "kayit-sil": "Sildi",
  "kullanici-ekle": "Yönetici ekledi",
  "kullanici-aktif": "Hesabı aktifleştirdi",
  "kullanici-pasif": "Hesabı pasifleştirdi",
  "sifre-sifirla": "Şifre sıfırladı",
  "iki-adim-ac": "İki adımlı girişi açtı",
  "iki-adim-kapat": "İki adımlı girişi kapattı",
  "iki-adim-sifirla": "İki adımlı girişi sıfırladı",
  "yedek-kod-kullanildi": "Yedek kodla girdi",
  "yedek-indir": "Veri yedeği indirdi",
  "sms-ac": "SMS'i açtı",
  "sms-kapat": "SMS'i kapattı",
  "sms-parca-bulundu": "Parça bulundu SMS'i gönderdi",
  "parca-bulundu-bildir": "Parça bulundu bildirimi gönderdi",
  "eposta-ac": "Müşteri e-postalarını açtı",
  "eposta-kapat": "Müşteri e-postalarını kapattı",
  "ayar-bulusma": "Buluşma ayarını değiştirdi",
};

const kindLabel: Record<string, string> = { listing: "İlan", offer: "Teklif", request: "Talep", interest: "İlgi bildirimi" };

const targetLabel = (target: string) => {
  const kind = target.split(":")[0] ?? "";
  return kindLabel[kind] ?? "";
};

const statusWords: Record<string, string> = {
  taslak: "taslak",
  yayinda: "yayında",
  rezerve: "rezerve",
  satildi: "satıldı",
  kaldirildi: "kaldırıldı",
  inceleniyor: "inceleniyor",
  "bilgi-bekleniyor": "bilgi bekleniyor",
  "teklif-verildi": "fiyat teklifi verildi",
  "kabul-edildi": "kabul edildi",
  reddedildi: "reddedildi",
};

/** Status codes in the server's summary ("durum yayinda → satildi") read as words. */
const readable = (detail: string) => detail.replace(/[a-z]+(?:-[a-z]+)*/g, (word) => statusWords[word] ?? word);

const AuditLog = () => {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    try {
      const result = await apiGet<{ entries: AuditEntry[]; more: boolean }>(`admin/audit${before ? `&before=${before}` : ""}`);
      setEntries((current) => (before ? [...(current ?? []), ...result.entries] : result.entries));
      setMore(result.more);
      setError("");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Panel
      title="İşlem geçmişi"
      action={
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="size-4" aria-hidden />
          Yenile
        </Button>
      }
    >
      {entries === null && !error && <LoadingBlock rows={4} />}
      {error && entries === null && (
        <p role="alert" className="p-5 text-sm text-danger">
          {error}
        </p>
      )}
      {entries !== null && entries.length === 0 && (
        <EmptyState icon={History} title="Henüz kayıt yok" className="border-0">
          Yöneticilerin girişleri ve ilan, teklif, talep değişiklikleri burada listelenir.
        </EmptyState>
      )}
      {entries !== null && entries.length > 0 && (
        <>
          <ol className="divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-0.5 px-5 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                <time dateTime={entry.at} className="shrink-0 text-xs tabular-nums text-subtle sm:w-36">
                  {formatDateTime(entry.at)}
                </time>
                <p className="min-w-0 text-sm">
                  <span className="font-semibold">{entry.user ?? "Sistem"}</span>{" "}
                  <span className="text-muted">
                    {targetLabel(entry.target) && `${targetLabel(entry.target).toLocaleLowerCase("tr")} · `}
                    {actionLabel[entry.action] ?? entry.action}
                  </span>
                  {entry.detail && <span className="block break-words text-muted sm:inline"> — {readable(entry.detail)}</span>}
                </p>
              </li>
            ))}
          </ol>
          {more && (
            <div className="border-t border-line p-3 text-center">
              <Button variant="ghost" size="sm" disabled={loading} onClick={() => void load(entries.at(-1)?.id)}>
                Daha eski kayıtlar
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
};

export const AdminSecurity = () => {
  const session = useAdminSession();
  const me = session.status === "signed-in" ? session.user : null;
  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Güvenlik" />
        <EmptyState icon={ShieldCheck} title="Bu sayfa canlı sitede çalışır">
          İki adımlı giriş, yedek ve işlem geçmişi sunucu gerektirir; demo sürümde yoktur.
        </EmptyState>
      </>
    );
  }
  return (
    <>
      <AdminPageHeader
        title="Güvenlik"
        description="Hesabının güvenliği, veri yedeği ve yöneticilerin yaptığı işlemlerin kaydı."
      />
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 xl:col-start-1 xl:row-start-1">
          <AuditLog />
        </div>
        <div className="flex flex-col gap-6">
          {me && <TwoFactorPanel key={me.id} user={me} />}
          <BackupPanel />
        </div>
      </div>
    </>
  );
};
