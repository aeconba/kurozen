"use client";

import { MailCheck, RefreshCw, Settings } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { apiGet, apiPost, errorText, serverMode, type NotifyEventSetting, type SettingsResponse } from "@/lib/api";
import { formatDateTime } from "@/lib/labels";
import { setServerSmsStatus, type SmsStatus } from "@/lib/server-db";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { Panel } from "./admin-ui";
import { ChannelSwitch } from "./channel-switch";
import { VISIT_SLOT_LABELS, VISIT_SLOTS, type VisitSlot } from "@/lib/visits";

type Save = (body: Record<string, unknown>) => Promise<SettingsResponse>;

/** Older log entries were written under these names before the notification centre. */
const extraPurposes: Record<string, string> = {
  login: "Giriş kodu",
  "account-code": "Hesap kodu (giriş / kayıt / silme)",
  "account-none": "Hesapsız adrese giriş denemesi",
  "email-verify": "E-posta doğrulama",
  "mail-test": "Test e-postası",
  "offer-status": "Teklif durumu",
  "new-offer": "Yeni teklif",
  "offer-reply": "Satıcı yanıt verdi",
  "offer-decision": "Satıcı kararı",
  "new-interest": "Yeni ilgi bildirimi",
  "new-request": "Yeni parça talebi",
};

const statusBadge = {
  sent: { tone: "ok", label: "Gönderildi" },
  failed: { tone: "danger", label: "Başarısız" },
  skipped: { tone: "warn", label: "Atlandı" },
} as const;

/* -------------------------------- Contact --------------------------------- */

const ContactPanel = ({ settings, save }: { settings: SettingsResponse; save: Save }) => {
  const toast = useToast();
  const [whatsapp, setWhatsapp] = useState(settings.contact.whatsapp ?? "");
  const [google, setGoogle] = useState(settings.contact.googleReview ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = whatsapp.trim() !== (settings.contact.whatsapp ?? "") || google.trim() !== (settings.contact.googleReview ?? "");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await save({ contact: { whatsapp: whatsapp.trim(), googleReview: google.trim() } });
      setWhatsapp(next.contact.whatsapp ?? "");
      setGoogle(next.contact.googleReview ?? "");
      setError("");
      toast("İletişim bilgileri kaydedildi");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="İletişim">
      <form onSubmit={submit} className="flex flex-col gap-4 p-5">
        <p className="text-sm leading-relaxed text-muted">Doldurulan bağlantılar sitede görünür; boş bırakılanlar gösterilmez.</p>
        <Field label="WhatsApp numarası" hint="905xxxxxxxxx biçiminde, başında + olmadan.">
          {(props) => (
            <input
              {...props}
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              placeholder="905xxxxxxxxx"
              value={whatsapp}
              onChange={(event) => setWhatsapp(event.target.value)}
              className={inputClass()}
            />
          )}
        </Field>
        <Field label="Google değerlendirme bağlantısı" hint="Google işletme profilindeki “Yorum iste” bağlantısı (g.page ya da google.com).">
          {(props) => (
            <input
              {...props}
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={300}
              placeholder="https://g.page/r/…/review"
              value={google}
              onChange={(event) => setGoogle(event.target.value)}
              className={inputClass()}
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {error}
          </p>
        )}
        <div>
          <Button type="submit" variant="secondary" disabled={busy || !dirty}>
            {busy ? "Kaydediliyor…" : "İletişimi kaydet"}
          </Button>
        </div>
      </form>
    </Panel>
  );
};

/* -------------------------------- Meeting --------------------------------- */

const WEEKDAY_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const WEEKDAY_LONG = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

/** Ayarlar → Buluşma: which weekdays and parts of the day the interest form offers; nothing ticked = off. */
const MeetingPanel = ({ settings, save }: { settings: SettingsResponse; save: Save }) => {
  const toast = useToast();
  const initial = settings.meeting ?? { days: [], slots: [], place: "" };
  const [days, setDays] = useState<number[]>(initial.days);
  const [slots, setSlots] = useState<VisitSlot[]>(initial.slots);
  const [place, setPlace] = useState(initial.place);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = (value: { days: number[]; slots: string[]; place: string }) => JSON.stringify([[...value.days].sort(), VISIT_SLOTS.filter((slot) => value.slots.includes(slot)), value.place.trim()]);
  const dirty = key({ days, slots, place }) !== key(initial);
  const on = days.length > 0 && slots.length > 0;

  const toggle = <T,>(list: T[], item: T, checked: boolean) => (checked ? [...list, item] : list.filter((value) => value !== item));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await save({ meeting: { days: [...days].sort(), slots, place: place.trim() } });
      const saved = next.meeting ?? { days: [], slots: [], place: "" };
      setDays(saved.days);
      setSlots(saved.slots);
      setPlace(saved.place);
      setError("");
      toast(next.meeting ? "Buluşma ayarı kaydedildi" : "Görme zamanı seçimi kapatıldı");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Buluşma">
      <form onSubmit={submit} className="flex flex-col gap-4 p-5">
        <p className="text-sm leading-relaxed text-muted">
          İlgi formunda müşteri, önümüzdeki 7 gün içinde burada işaretlediğin günlerden ve aralıklardan en fazla üç zaman
          seçer; sen onaylar ya da başka bir zaman önerirsin.
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">Günler</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_SHORT.map((label, index) => {
              const day = index + 1;
              const checked = days.includes(day);
              return (
                <label
                  key={day}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-fg/40",
                    checked ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-fg",
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    aria-label={WEEKDAY_LONG[index]}
                    onChange={(event) => setDays(toggle(days, day, event.target.checked))}
                  />
                  <span aria-hidden>{label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">Saat aralıkları</legend>
          <div className="flex flex-wrap gap-2">
            {VISIT_SLOTS.map((slot) => {
              const checked = slots.includes(slot);
              return (
                <label
                  key={slot}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-fg/40",
                    checked ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-fg",
                  )}
                >
                  <input type="checkbox" className="sr-only" checked={checked} onChange={(event) => setSlots(toggle(slots, slot, event.target.checked))} />
                  {VISIT_SLOT_LABELS[slot]}
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Buluşma yeri" optional hint="Örneğin semt ya da buluşma noktası. Boş bırakırsan gösterilmez.">
          {(props) => (
            <input {...props} maxLength={200} autoComplete="off" value={place} onChange={(event) => setPlace(event.target.value)} className={inputClass()} />
          )}
        </Field>
        <p className="text-[13px] text-subtle">
          {on ? "Açık: ilgi formunda zaman seçimi görünür." : "Kapalı: ilgi formunda zaman seçimi görünmez."}
        </p>
        {error && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {error}
          </p>
        )}
        <div>
          <Button type="submit" variant="secondary" disabled={busy || !dirty}>
            {busy ? "Kaydediliyor…" : "Buluşmayı kaydet"}
          </Button>
        </div>
      </form>
    </Panel>
  );
};

/* --------------------------------- Limits --------------------------------- */

const LimitField = ({
  label,
  hint,
  value,
  max,
  name,
  save,
}: {
  label: string;
  hint: string;
  value: number;
  max: number;
  name: "smsDaily" | "mailHourly";
  save: Save;
}) => {
  const toast = useToast();
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const number = Number(draft);
  const dirty = draft.trim() !== String(value);

  const submit = async () => {
    if (!Number.isInteger(number) || number < 1 || number > max) {
      setError(`1 ile ${max.toLocaleString("tr-TR")} arasında bir sayı yaz.`);
      return;
    }
    setBusy(true);
    try {
      const next = await save({ limits: { [name]: number } });
      setDraft(String(next.limits[name]));
      setError("");
      toast("Sınır kaydedildi");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Field label={label} hint={hint} error={error}>
      {(props) => (
        <div className="flex gap-2">
          <input
            {...props}
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError("");
            }}
            className={inputClass(Boolean(error), "w-28")}
          />
          <Button type="button" variant="secondary" disabled={busy || !dirty} onClick={() => void submit()}>
            Kaydet
          </Button>
        </div>
      )}
    </Field>
  );
};

/* ------------------------------ SMS and e-mail ---------------------------- */

const SmsPanel = ({ settings, save, reload }: { settings: SettingsResponse; save: Save; reload: (next: SettingsResponse) => void }) => {
  const toast = useToast();
  const { sms } = settings;
  return (
    <Panel title="SMS">
      <div className="flex flex-col gap-4 p-5">
        <ChannelSwitch
          label="SMS ile giriş ve bildirim"
          description={
            sms.on
              ? "Girişte SMS kodu isteniyor; açık olaylar için doğrulanmış numaralara SMS gidiyor."
              : "Kapalı. Müşteriler yalnızca numarayla giriş yapıyor, SMS gitmiyor."
          }
          on={sms.configured && sms.on}
          configured={sms.configured}
          notConfiguredHint="Kapalı. NetGSM bilgileri config.php'de yok; müşteriler numarayla giriş yapıyor."
          changedBy={sms.changedBy}
          changedAt={sms.changedAt}
          confirmOnText={
            <>
              <ul className="flex list-disc flex-col gap-1.5 pl-5">
                <li>Müşteriler girişte numaralarına gelen kodu yazacak.</li>
                <li>Teklif göndermek ve parça talebi bırakmak için giriş zorunlu olacak.</li>
                <li>Açık olaylarda doğrulanmış numaralara SMS gidecek (NetGSM ücretlendirir).</li>
              </ul>
              <p className="mt-3">Açtıktan sonra kendi numaranla giriş yapıp kodun geldiğini dene. Gelmezse buradan hemen kapatabilirsin.</p>
            </>
          }
          onChange={async (next) => {
            try {
              const result = await apiPost<{ sms: SmsStatus }>("admin/sms-switch", { on: next });
              setServerSmsStatus(result.sms);
              reload({ ...settings, sms: result.sms });
              toast(next ? "SMS açıldı: girişte kod istenecek" : "SMS kapatıldı: giriş yalnızca numarayla");
            } catch (error) {
              toast(errorText(error), "danger");
            }
          }}
        />
        <LimitField
          label="Günlük en fazla SMS"
          hint="Sınır dolunca o gün SMS gönderilmez; gönderimler günlükte “atlandı” görünür."
          value={settings.limits.smsDaily}
          max={5000}
          name="smsDaily"
          save={save}
        />
      </div>
    </Panel>
  );
};

const MailPanel = ({ settings, save, reload }: { settings: SettingsResponse; save: Save; reload: (next: SettingsResponse) => void }) => {
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const { mail } = settings;

  const sendTest = async () => {
    setTesting(true);
    try {
      const result = await apiPost<{ sent: boolean }>("admin/mail-test", {});
      toast(result.sent ? "Test e-postası gönderildi; gelen kutunu kontrol et" : "Test e-postası gönderilemedi; ayrıntı son gönderimlerde", result.sent ? undefined : "danger");
      reload(await apiGet<SettingsResponse>("admin/settings"));
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Panel title="E-posta">
      <div className="flex flex-col gap-4 p-5">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted">Durum</dt>
          <dd className={cn("font-semibold", mail.configured ? "text-ok" : "text-subtle")}>
            {mail.configured ? `Ayarlı (${mail.transport === "smtp" ? "SMTP" : "sunucunun e-postası"})` : "Ayarlanmadı"}
          </dd>
          <dt className="text-muted">Gönderen</dt>
          <dd className="truncate">{mail.from ?? "—"}</dd>
        </dl>
        <ChannelSwitch
          label="Müşterilere e-posta gönder"
          description={
            mail.customersOn
              ? "Açık. Müşteri hesaplarına teklif, talep, ilgi ve fiyat alarmı bildirimleri e-postayla gidiyor."
              : "Kapalı. Müşterilere yalnızca giriş ve kayıt kodları gidiyor; bildirimler yalnızca yöneticilere."
          }
          on={mail.configured && mail.customersOn}
          configured={mail.configured}
          notConfiguredHint="Kapalı. E-posta bilgileri config.php'de yok."
          changedBy={mail.changedBy}
          changedAt={mail.changedAt}
          confirmOnText={
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              <li>Hesabıyla giriş yapan müşterilere tekliflerinin, taleplerinin ve ilgilendiği ilanların gelişmeleri e-postayla gider.</li>
              <li>Adresler kayıtta kodla doğrulandığı için ayrıca doğrulama bağlantısı gerekmez.</li>
              <li>Müşteri bildirimleri Hesabım sayfasından ya da her e-postadaki bağlantıdan kapatabilir.</li>
            </ul>
          }
          onChange={async (next) => {
            try {
              const result = await apiPost<{ mail: SettingsResponse["mail"] }>("admin/mail-switch", { on: next });
              reload({ ...settings, mail: result.mail });
              toast(next ? "Müşteri e-postaları açıldı" : "Müşteri e-postaları kapatıldı");
            } catch (error) {
              toast(errorText(error), "danger");
            }
          }}
        />
        <LimitField
          label="Saatlik en fazla e-posta"
          hint="Sınır dolunca o saat e-posta gönderilmez."
          value={settings.limits.mailHourly}
          max={1000}
          name="mailHourly"
          save={save}
        />
        <div>
          <Button type="button" variant="secondary" disabled={testing || !mail.configured} onClick={() => void sendTest()}>
            <MailCheck className="size-4" aria-hidden />
            {testing ? "Gönderiliyor…" : "Kendime test e-postası gönder"}
          </Button>
          <p className="mt-1.5 text-[13px] text-subtle">Kullanıcılar sayfasında profiline yazdığın adrese gider.</p>
        </div>
      </div>
    </Panel>
  );
};

/* ------------------------------ Event switches ---------------------------- */

type Channel = "sms" | "mail";

const EventGroup = ({
  title,
  events,
  draft,
  channelOff,
  onToggle,
}: {
  title: string;
  events: NotifyEventSetting[];
  draft: Record<string, { sms: boolean; mail: boolean }>;
  channelOff: Record<Channel, string | null>;
  onToggle: (key: string, channel: Channel, value: boolean) => void;
}) => (
  <div>
    <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-end gap-x-2 border-b border-line px-5 pb-2 pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">{title}</h3>
      {(["sms", "mail"] as const).map((channel) => (
        <div key={channel} className="flex flex-col items-center gap-1 text-center">
          {channelOff[channel] && (
            <Badge tone="outline" className="px-1.5 py-0.5 text-[10px]">
              kanal kapalı
            </Badge>
          )}
          <span className="text-xs font-semibold text-muted">{channel === "sms" ? "SMS" : "E-posta"}</span>
        </div>
      ))}
    </div>
    <ul className="divide-y divide-line">
      {events.map((event) => (
        <li key={event.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-x-2 px-5 py-3">
          <span className="text-sm">{event.label}</span>
          {(["sms", "mail"] as const).map((channel) => (
            <label key={channel} className="flex cursor-pointer justify-center py-1">
              <input
                type="checkbox"
                aria-label={`${event.label}: ${channel === "sms" ? "SMS" : "e-posta"}`}
                checked={draft[event.key]?.[channel] ?? false}
                onChange={(change) => onToggle(event.key, channel, change.target.checked)}
                className="size-5 cursor-pointer accent-[var(--fg)]"
              />
            </label>
          ))}
        </li>
      ))}
    </ul>
  </div>
);

const EventsPanel = ({ settings, save }: { settings: SettingsResponse; save: Save }) => {
  const toast = useToast();
  const saved = useMemo(() => Object.fromEntries(settings.events.map((event) => [event.key, { sms: event.sms, mail: event.mail }])), [settings.events]);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(saved), [saved]);

  const changes = Object.fromEntries(
    Object.entries(draft).flatMap(([key, value]) => {
      const before = saved[key];
      if (!before) return [];
      const diff: Partial<Record<Channel, boolean>> = {};
      if (value.sms !== before.sms) diff.sms = value.sms;
      if (value.mail !== before.mail) diff.mail = value.mail;
      return Object.keys(diff).length ? [[key, diff]] : [];
    }),
  );
  const dirty = Object.keys(changes).length > 0;
  const smsOff = !settings.sms.configured ? "ayarlanmadı" : !settings.sms.on ? "kapalı" : null;
  const mailOff = !settings.mail.configured ? "ayarlanmadı" : null;
  const customerMailOff = mailOff ?? (!settings.mail.customersOn ? "kapalı" : null);

  const submit = async () => {
    setBusy(true);
    try {
      await save({ events: changes });
      toast("Bildirim ayarları kaydedildi");
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key: string, channel: Channel, value: boolean) =>
    setDraft((current) => {
      const row = current[key] ?? { sms: false, mail: false };
      return { ...current, [key]: { ...row, [channel]: value } };
    });

  return (
    <Panel title="Bildirimler">
      <p className="px-5 pt-4 text-sm leading-relaxed text-muted">
        Hangi olayda hangi kanaldan haber gideceğini seç. SMS yalnızca kodla doğrulanmış numaralara, e-posta yalnızca
        doğrulanmış adreslere gider. Kanal kapalıyken seçim saklanır, kanal açılınca geçerli olur.
      </p>
      <EventGroup
        title="Müşteriye"
        events={settings.events.filter((event) => event.audience === "customer")}
        draft={draft}
        channelOff={{ sms: smsOff, mail: customerMailOff }}
        onToggle={toggle}
      />
      <EventGroup
        title="Yöneticiye"
        events={settings.events.filter((event) => event.audience === "admin")}
        draft={draft}
        channelOff={{ sms: smsOff, mail: mailOff }}
        onToggle={toggle}
      />
      <p className="border-t border-line px-5 py-3 text-[13px] text-subtle">
        Yönetici SMS'leri, Kullanıcılar sayfasında profiline cep telefonu yazan yöneticilere gider.
      </p>
      {dirty && (
        <div className="sticky bottom-0 flex flex-col gap-3 rounded-b-xl border-t border-line bg-surface px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium">Kaydedilmemiş değişiklikler var.</p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(saved)}>
              Vazgeç
            </Button>
            <Button type="button" disabled={busy} onClick={() => void submit()}>
              {busy ? "Kaydediliyor…" : "Bildirimleri kaydet"}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
};

/* ---------------------------------- Log ----------------------------------- */

const LogPanel = ({ settings }: { settings: SettingsResponse }) => {
  const labels = useMemo(
    () => ({ ...extraPurposes, ...Object.fromEntries(settings.events.map((event) => [event.key, event.label])) }),
    [settings.events],
  );
  return (
    <Panel title="Son gönderimler">
      {settings.log.length === 0 ? (
        <p className="p-5 text-sm text-muted">Henüz SMS ya da e-posta gönderilmedi.</p>
      ) : (
        <ul className="divide-y divide-line">
          {settings.log.map((entry, index) => {
            const badge = statusBadge[entry.status] ?? statusBadge.skipped;
            return (
              <li key={`${entry.at}-${index}`} className="flex flex-col gap-1 px-5 py-3 sm:grid sm:grid-cols-[9.5rem_minmax(0,1fr)_4.5rem_6.5rem] sm:items-center sm:gap-3">
                <span className="text-xs tabular-nums text-subtle">{formatDateTime(entry.at)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{labels[entry.purpose] ?? entry.purpose}</span>
                  {entry.detail && <span className="block truncate text-xs text-subtle">{entry.detail}</span>}
                </span>
                <span className="text-xs text-muted">{entry.channel === "sms" ? "SMS" : "E-posta"}</span>
                <span>
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};

/* ---------------------------------- Page ---------------------------------- */

export const AdminSettings = () => {
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setSettings(await apiGet<SettingsResponse>("admin/settings"));
    } catch (caught) {
      setError(errorText(caught));
    }
  }, []);

  useEffect(() => {
    if (serverMode) void load();
  }, [load]);

  const save: Save = useCallback(async (body) => {
    const next = await apiPost<SettingsResponse>("admin/settings", body);
    setSettings(next);
    return next;
  }, []);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Ayarlar" />
        <EmptyState icon={Settings} title="Bu sayfa canlı sitede çalışır">
          İletişim bağlantıları, SMS ve e-posta ayarları sunucu gerektirir; demo sürümde yoktur.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader
        title="Ayarlar"
        description="Sitedeki iletişim bağlantıları, SMS ve e-posta kanalları, görmeye gelme zamanları ve hangi olayda kime haber gideceği."
      />
      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="Ayarlar yüklenemedi"
          action={
            <Button variant="secondary" onClick={() => void load()}>
              Tekrar dene
            </Button>
          }
        >
          {error}
        </EmptyState>
      ) : !settings ? (
        <LoadingBlock label="Ayarlar yükleniyor" />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-3">
            <ContactPanel settings={settings} save={save} />
            <SmsPanel settings={settings} save={save} reload={setSettings} />
            <MailPanel settings={settings} save={save} reload={setSettings} />
          </div>
          <MeetingPanel settings={settings} save={save} />
          <EventsPanel settings={settings} save={save} />
          <LogPanel settings={settings} />
        </div>
      )}
    </>
  );
};
