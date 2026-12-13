"use client";

import { ArrowLeft, BellRing, KeyRound, MessagesSquare, RefreshCw, Send, ServerOff, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { currentAdmin, setAdminUser, useAdminSession } from "@/lib/admin-session";
import { refreshUnread } from "@/lib/admin-unread";
import { apiGet, apiPost, errorText, serverMode, type AdminUser, type Conversation, type Message } from "@/lib/api";
import { formatDateTime } from "@/lib/labels";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Checkbox, Field } from "../ui/field";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { MIN_PASSWORD_LENGTH } from "./admin-auth";
import { AdminPageHeader } from "./admin-shell";
import { Panel, RelativeTime } from "./admin-ui";

const ServerRequired = ({ title }: { title: string }) => (
  <>
    <AdminPageHeader title={title} />
    <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
      Ekip hesapları ve mesajlar kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır. Bu demo sürümünde sunucu
      yoktur.
    </EmptyState>
  </>
);

const Avatar = ({ user, className }: { user: AdminUser; className?: string }) => (
  <span
    aria-hidden
    className={cn(
      "grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold uppercase",
      user.active ? "bg-inverse text-inverse-fg" : "bg-raised text-subtle",
      className,
    )}
  >
    {user.displayName.slice(0, 1)}
  </span>
);

/* -------------------------------- Messages -------------------------------- */

const THREAD_POLL_MS = 8_000;
const LIST_POLL_MS = 20_000;

const useVisibleInterval = (callback: () => void, ms: number) => {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") saved.current();
    }, ms);
    return () => window.clearInterval(timer);
  }, [ms]);
};

const Thread = ({ peer, onBack, onActivity }: { peer: AdminUser; onBack: () => void; onActivity: () => void }) => {
  const me = currentAdmin();
  const toast = useToast();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const lastId = messages?.at(-1)?.id ?? 0;

  const markRead = useCallback(
    async (list: Message[]) => {
      if (!list.some((message) => message.from === peer.id && !message.readAt)) return;
      await apiPost("messages/read", { with: peer.id }).catch(() => undefined);
      void refreshUnread();
      onActivity();
    },
    [peer.id, onActivity],
  );

  useEffect(() => {
    let cancelled = false;
    setMessages(null);
    apiGet<{ messages: Message[] }>("messages/thread", { with: peer.id }).then(
      ({ messages: list }) => {
        if (cancelled) return;
        setMessages(list);
        void markRead(list);
      },
      (error) => !cancelled && toast(errorText(error), "danger"),
    );
    return () => {
      cancelled = true;
    };
  }, [peer.id, markRead, toast]);

  const poll = useCallback(async () => {
    if (messages === null) return;
    try {
      const { messages: fresh } = await apiGet<{ messages: Message[] }>("messages/thread", {
        with: peer.id,
        after: lastId,
      });
      if (!fresh.length) return;
      setMessages((old) => [...(old ?? []), ...fresh.filter((item) => !old?.some((known) => known.id === item.id))]);
      void markRead(fresh);
    } catch {
      // Next tick tries again.
    }
  }, [messages, peer.id, lastId, markRead]);
  useVisibleInterval(() => void poll(), THREAD_POLL_MS);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages?.length]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const { message } = await apiPost<{ message: Message }>("messages/send", { to: peer.id, body });
      setMessages((old) => [...(old ?? []), message]);
      setDraft("");
      onActivity();
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label={`${peer.displayName} ile mesajlar`} className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 grid size-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-fg md:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden />
          <span className="sr-only">Sohbetlere dön</span>
        </button>
        <Avatar user={peer} />
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{peer.displayName}</h2>
          <p className="truncate text-xs text-subtle">
            @{peer.username}
            {!peer.active && " · pasif"}
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages === null ? (
          <LoadingBlock rows={3} />
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-subtle">Henüz mesaj yok. İlk mesajı sen yaz.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {messages.map((message) => {
              const mine = message.from === me?.id;
              return (
                <li key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed sm:max-w-[70%]",
                      mine ? "rounded-br-md bg-inverse text-inverse-fg" : "rounded-bl-md bg-raised text-fg",
                    )}
                  >
                    <span className="sr-only">{mine ? "Sen: " : `${peer.displayName}: `}</span>
                    <p className="whitespace-pre-wrap break-words">{message.body}</p>
                    <p className={cn("mt-1 text-[11px] tabular-nums", mine ? "text-inverse-fg/60" : "text-subtle")}>
                      <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
                      {mine && message.readAt && " · okundu"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={bottom} />
      </div>

      {peer.active ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
          <label htmlFor="mesaj" className="sr-only">
            Mesaj
          </label>
          <textarea
            id="mesaj"
            rows={1}
            maxLength={4000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Mesaj yaz…"
            title="Enter gönderir, Shift + Enter yeni satır"
            className={inputClass(false, "max-h-40 min-h-11 resize-none")}
          />
          <Button type="submit" disabled={sending || !draft.trim()} className="h-11 shrink-0">
            <Send className="size-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">Gönder</span>
          </Button>
        </form>
      ) : (
        <p className="border-t border-line p-4 text-center text-sm text-subtle">Bu hesap pasif; mesaj gönderilemez.</p>
      )}
    </section>
  );
};

export const AdminMessages = () => {
  const session = useAdminSession();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await apiGet<{ conversations: Conversation[] }>("messages/conversations");
      setConversations(result.conversations);
      setError("");
    } catch (caught) {
      setError(errorText(caught));
    }
  }, []);

  useEffect(() => {
    if (serverMode && session.status === "signed-in") void load();
  }, [load, session.status]);
  useVisibleInterval(() => void load(), LIST_POLL_MS);

  if (!serverMode) return <ServerRequired title="Mesajlar" />;

  const peer = conversations?.find((item) => item.user.id === selected)?.user;

  return (
    <>
      <AdminPageHeader title="Mesajlar" description="Yöneticiler arasında kısa notlar ve iş takibi." />
      {error && !conversations ? (
        <EmptyState
          icon={MessagesSquare}
          title="Mesajlar yüklenemedi"
          action={
            <Button variant="secondary" onClick={() => void load()}>
              <RefreshCw className="size-4" aria-hidden />
              Tekrar dene
            </Button>
          }
        >
          {error}
        </EmptyState>
      ) : !conversations ? (
        <LoadingBlock rows={3} />
      ) : conversations.length === 0 ? (
        <EmptyState icon={Users} title="Henüz başka yönetici yok">
          Mesajlaşmak için Kullanıcılar sayfasından bir yönetici hesabı ekle.
        </EmptyState>
      ) : (
        <div className="flex h-[calc(100dvh-13rem)] min-h-[28rem] overflow-hidden rounded-xl border border-line bg-canvas">
          <nav
            aria-label="Sohbetler"
            className={cn(
              "w-full shrink-0 overflow-y-auto border-line md:block md:w-72 md:border-r",
              peer ? "hidden" : "block",
            )}
          >
            <ul className="divide-y divide-line">
              {conversations.map(({ user, last, unread }) => (
                <li key={user.id}>
                  <button
                    type="button"
                    aria-current={user.id === selected ? "true" : undefined}
                    onClick={() => setSelected(user.id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface",
                      user.id === selected && "bg-surface",
                    )}
                  >
                    <Avatar user={user} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-sm", unread ? "font-bold" : "font-semibold")}>
                          {user.displayName}
                        </span>
                        {last && <RelativeTime iso={last.createdAt} className="shrink-0 text-[11px] text-subtle" />}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn("truncate text-xs", unread ? "text-fg" : "text-subtle")}>
                          {last ? last.body : "Henüz mesaj yok"}
                        </span>
                        {unread > 0 && (
                          <span className="ml-auto rounded-md bg-inverse px-1.5 text-xs font-semibold leading-5 tabular-nums text-inverse-fg">
                            <span className="sr-only">okunmamış: </span>
                            {unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {peer ? (
            <Thread key={peer.id} peer={peer} onBack={() => setSelected(null)} onActivity={() => void load()} />
          ) : (
            <div className="hidden flex-1 flex-col items-center justify-center gap-3 p-8 text-center md:flex">
              <MessagesSquare className="size-8 text-subtle" strokeWidth={1.5} aria-hidden />
              <p className="text-sm text-muted">Soldan bir yönetici seç.</p>
            </div>
          )}
        </div>
      )}
    </>
  );
};

/* ---------------------------------- Users --------------------------------- */

/** A readable temporary password: no look-alike characters, about 70 bits of randomness. */
const randomPassword = () => {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
};

const TempPasswordField = ({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) => (
  <Field
    label="Geçici şifre"
    hint={`En az ${MIN_PASSWORD_LENGTH} karakter. Kişiye yüz yüze ya da güvenli bir kanaldan ilet; ilk girişte kendi şifresini belirleyecek.`}
    error={error}
  >
    {(props) => (
      <div className="flex gap-2">
        <input
          {...props}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass(Boolean(error), "font-mono")}
        />
        <Button variant="secondary" onClick={() => onChange(randomPassword())} className="shrink-0">
          Oluştur
        </Button>
      </div>
    )}
  </Field>
);

const DialogActions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">{children}</div>
);

const AddUserDialog = ({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (users: AdminUser[]) => void;
}) => {
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"username" | "password", string>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername("");
    setDisplayName("");
    setPassword(randomPassword());
    setErrors({});
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = username.trim().toLowerCase();
    const found: typeof errors = {};
    if (!/^[a-z0-9._-]{3,32}$/.test(clean))
      found.username = "3-32 karakter; yalnızca küçük harf, rakam, nokta, tire ve alt çizgi.";
    if (password.length < MIN_PASSWORD_LENGTH) found.password = `En az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { users } = await apiPost<{ users: AdminUser[] }>("users/create", {
        username: clean,
        displayName: displayName.trim(),
        password,
      });
      onSaved(users);
      toast(`@${clean} eklendi. Geçici şifreyi kendisine ilet.`);
      onClose();
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Yönetici ekle"
      description="Yeni hesap yönetim paneline tam erişimle girer."
    >
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <Field label="Kullanıcı adı" hint="Örn. ayse.k — girişte bu yazılır." error={errors.username}>
          {(props) => (
            <input
              {...props}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className={inputClass(Boolean(errors.username))}
            />
          )}
        </Field>
        <Field label="Görünen ad" optional>
          {(props) => (
            <input
              {...props}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className={inputClass(false)}
            />
          )}
        </Field>
        <TempPasswordField value={password} onChange={setPassword} error={errors.password} />
        <DialogActions>
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" disabled={busy}>
            <UserPlus className="size-4" aria-hidden />
            {busy ? "Ekleniyor…" : "Yöneticiyi ekle"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

const ResetPasswordDialog = ({
  user,
  onClose,
  onSaved,
}: {
  user: AdminUser | null;
  onClose: () => void;
  onSaved: (users: AdminUser[]) => void;
}) => {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setPassword(randomPassword());
    setError("");
  }, [user]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`En az ${MIN_PASSWORD_LENGTH} karakter olmalı.`);
      return;
    }
    setBusy(true);
    try {
      const { users } = await apiPost<{ users: AdminUser[] }>("users/reset", { id: user.id, password });
      onSaved(users);
      toast(`@${user.username} için geçici şifre belirlendi.`);
      onClose();
    } catch (caught) {
      toast(errorText(caught), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      onClose={onClose}
      title={user ? `${user.displayName} için şifre sıfırla` : "Şifre sıfırla"}
      description="Açık oturumları kapanır; ilk girişte yeni şifresini kendisi belirler."
      size="sm"
    >
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <TempPasswordField value={password} onChange={setPassword} error={error} />
        <DialogActions>
          <Button variant="ghost" onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" disabled={busy}>
            <KeyRound className="size-4" aria-hidden />
            {busy ? "Kaydediliyor…" : "Şifreyi sıfırla"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

const UserState = ({ user }: { user: AdminUser }) =>
  !user.active ? (
    <Badge tone="neutral">Pasif</Badge>
  ) : user.mustChangePassword ? (
    <Badge tone="warn">Şifre belirlemesi bekleniyor</Badge>
  ) : (
    <Badge tone="ok">Aktif</Badge>
  );

/** The signed-in admin's own e-mail (and optional mobile number) for "new offer / request / interest" notices. */
const NotifySettings = ({ user, mail }: { user: AdminUser; mail: boolean | undefined }) => {
  const toast = useToast();
  const [email, setEmail] = useState(user.email ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [notify, setNotify] = useState(user.notify ?? true);
  const [error, setError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [busy, setBusy] = useState(false);
  const phoneDigits = phone.replace(/\D+/g, "").replace(/^(90|0)(?=5\d{9}$)/, "");
  const dirty = email.trim() !== (user.email ?? "") || phoneDigits !== (user.phone ?? "") || notify !== (user.notify ?? true);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const value = email.trim();
    if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Geçerli bir e-posta adresi yaz.");
      return;
    }
    if (phoneDigits && !/^5\d{9}$/.test(phoneDigits)) {
      setPhoneError("Cep telefonunu 5xx xxx xx xx biçiminde yaz.");
      return;
    }
    setBusy(true);
    try {
      const result = await apiPost<{ user: AdminUser }>("auth/profile", { email: value, notify, phone: phoneDigits });
      setAdminUser(result.user);
      setPhone(result.user.phone ?? "");
      setError("");
      setPhoneError("");
      toast("Bildirim ayarın kaydedildi");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Bildirimlerin">
      <form onSubmit={save} className="flex flex-col gap-4 p-5">
        <p className="flex gap-2 text-sm leading-relaxed text-muted">
          <BellRing className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
          Yeni teklif, parça talebi ya da ilgi bildirimi gelince bu adrese kısa bir e-posta gider. E-postada müşteri
          bilgisi yer almaz; ayrıntılar panelde.
        </p>
        {mail === false && (
          <p className="rounded-lg bg-warn-soft p-3 text-xs leading-relaxed text-warn">
            Sunucuda gönderici adresi ayarlanmamış; config.php içine mail ayarı eklenene kadar e-posta gitmez.
          </p>
        )}
        <Field label="E-posta adresi" hint="Boş bırakırsan e-posta gönderilmez." error={error}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="email"
              maxLength={190}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError("");
              }}
              className={inputClass(Boolean(error))}
            />
          )}
        </Field>
        <Field
          label="Cep telefonu (yönetici SMS'leri için, isteğe bağlı)"
          hint="Yönetici SMS'leri varsayılan olarak kapalıdır; Ayarlar sayfasından olay bazında açılır."
          error={phoneError}
        >
          {(props) => (
            <input
              {...props}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={16}
              placeholder="5xx xxx xx xx"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                if (phoneError) setPhoneError("");
              }}
              className={inputClass(Boolean(phoneError))}
            />
          )}
        </Field>
        <Checkbox checked={notify} onChange={setNotify}>
          Yeni kayıtlar için bana bildirim gönder
        </Checkbox>
        <div>
          <Button type="submit" variant="secondary" disabled={busy || !dirty}>
            {busy ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </div>
      </form>
    </Panel>
  );
};

export const AdminUsers = () => {
  const session = useAdminSession();
  const toast = useToast();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<AdminUser | null>(null);
  const [deactivating, setDeactivating] = useState<AdminUser | null>(null);
  const [clearing2fa, setClearing2fa] = useState<AdminUser | null>(null);
  const me = session.status === "signed-in" ? session.user : null;
  const [mail, setMail] = useState<boolean | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const result = await apiGet<{ users: AdminUser[]; mail?: boolean }>("users/list");
      setUsers(result.users);
      setMail(result.mail);
      setError("");
    } catch (caught) {
      setError(errorText(caught));
    }
  }, []);

  useEffect(() => {
    if (serverMode && session.status === "signed-in") void load();
  }, [load, session.status]);

  if (!serverMode) return <ServerRequired title="Kullanıcılar" />;

  const setActive = async (user: AdminUser, active: boolean) => {
    try {
      setUsers((await apiPost<{ users: AdminUser[] }>("users/update", { id: user.id, active })).users);
      toast(active ? `@${user.username} yeniden aktif.` : `@${user.username} pasifleştirildi; oturumu kapandı.`);
    } catch (caught) {
      toast(errorText(caught), "danger");
    }
  };

  const reset2fa = async (user: AdminUser) => {
    try {
      setUsers((await apiPost<{ users: AdminUser[] }>("users/reset-2fa", { id: user.id })).users);
      toast(`@${user.username} için iki adımlı giriş kapatıldı; oturumu kapandı.`);
    } catch (caught) {
      toast(errorText(caught), "danger");
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Kullanıcılar"
        description="Yönetim paneline girebilen hesaplar. Yeni yöneticileri burada eklersin."
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus className="size-4" aria-hidden />
            Yönetici ekle
          </Button>
        }
      />
      {error && !users ? (
        <EmptyState
          icon={Users}
          title="Kullanıcılar yüklenemedi"
          action={
            <Button variant="secondary" onClick={() => void load()}>
              <RefreshCw className="size-4" aria-hidden />
              Tekrar dene
            </Button>
          }
        >
          {error}
        </EmptyState>
      ) : !users ? (
        <LoadingBlock rows={3} />
      ) : (
        <Panel title={`${users.filter((user) => user.active).length} aktif hesap`}>
          <ul className="divide-y divide-line">
            {users.map((user) => {
              const self = user.id === me?.id;
              return (
                <li key={user.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar user={user} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                        <span className="truncate">{user.displayName}</span>
                        {self && <span className="text-xs font-normal text-subtle">(sen)</span>}
                        <UserState user={user} />
                        {user.twoFactor && (
                          <Badge tone="outline">
                            <ShieldCheck className="size-3" aria-hidden />2 adımlı
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-subtle">
                        @{user.username} · Son giriş:{" "}
                        {user.lastLoginAt ? <RelativeTime iso={user.lastLoginAt} /> : "henüz yok"}
                      </p>
                    </div>
                  </div>
                  {!self && (
                    <div className="flex flex-wrap gap-2 sm:shrink-0">
                      {user.active && (
                        <Button size="sm" variant="secondary" onClick={() => setResetting(user)}>
                          <KeyRound className="size-4" aria-hidden />
                          Şifre sıfırla
                        </Button>
                      )}
                      {user.twoFactor && (
                        <Button size="sm" variant="ghost" onClick={() => setClearing2fa(user)}>
                          2 adımlıyı sıfırla
                        </Button>
                      )}
                      {user.active ? (
                        <Button size="sm" variant="ghost" onClick={() => setDeactivating(user)}>
                          Pasifleştir
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => void setActive(user, true)}>
                          Aktifleştir
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {me && (
        <div className="mt-6">
          <NotifySettings key={me.id} user={me} mail={mail} />
        </div>
      )}

      <AddUserDialog open={adding} onClose={() => setAdding(false)} onSaved={setUsers} />
      <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} onSaved={setUsers} />
      <Dialog
        open={Boolean(deactivating)}
        onClose={() => setDeactivating(null)}
        title={deactivating ? `${deactivating.displayName} pasifleştirilsin mi?` : "Pasifleştir"}
        description="Hesap silinmez; giriş yapamaz ve açık oturumu kapanır. İstediğin zaman yeniden aktifleştirebilirsin."
        size="sm"
      >
        <DialogActions>
          <Button variant="ghost" onClick={() => setDeactivating(null)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deactivating) void setActive(deactivating, false);
              setDeactivating(null);
            }}
          >
            @{deactivating?.username} hesabını pasifleştir
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(clearing2fa)}
        onClose={() => setClearing2fa(null)}
        title={clearing2fa ? `${clearing2fa.displayName} için iki adımlı giriş sıfırlansın mı?` : "İki adımlı girişi sıfırla"}
        description="Telefonunu kaybeden bir yönetici için. Kişi yalnızca şifresiyle girebilir, açık oturumu kapanır; sonra Güvenlik sayfasından yeniden kurmalı. İşlem geçmişine yazılır."
        size="sm"
      >
        <DialogActions>
          <Button variant="ghost" onClick={() => setClearing2fa(null)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (clearing2fa) void reset2fa(clearing2fa);
              setClearing2fa(null);
            }}
          >
            İki adımlı girişi sıfırla
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
