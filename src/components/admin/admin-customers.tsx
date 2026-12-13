"use client";

import { ArrowLeft, Ban, Globe, Search, ServerOff, ShieldOff, UserRound, UserX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { formatDateTime } from "@/lib/labels";
import { formatPhoneIntl } from "@/lib/validation";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, Panel, RelativeTime } from "./admin-ui";

type Status = "active" | "banned" | "deleted";

type Customer = {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  deletedAt: string | null;
  online: boolean;
  status: Status;
  ipBlocked: boolean;
  records: number;
};

type Counts = { total: number; online: number; deleted: number; banned: number };

type CustomerRecord = {
  kind: "offer" | "interest" | "request" | "build" | "alert";
  id: string;
  title: string;
  status: string | null;
  createdAt: string;
  listingId?: string;
};

type Filter = "" | "online" | "banned" | "deleted";

const statusLabel: Record<Status, string> = { active: "Etkin", banned: "Yasaklı", deleted: "Silinmiş" };
const statusTone = { active: "ok", banned: "danger", deleted: "outline" } as const;

const kindLabel: Record<CustomerRecord["kind"], string> = {
  offer: "Satış teklifi",
  interest: "İlgi bildirimi",
  request: "Parça talebi",
  build: "Sistem talebi",
  alert: "Fiyat alarmı",
};

const recordHref = (record: CustomerRecord) => {
  if (record.kind === "offer") return `/yonetim/teklif/?id=${encodeURIComponent(record.id)}`;
  if (record.kind === "interest") return "/yonetim/ilgi/";
  if (record.kind === "request") return "/yonetim/talepler/";
  if (record.kind === "build") return "/yonetim/sistem/";
  return `/ilan/?id=${encodeURIComponent(record.listingId ?? "")}`;
};

const displayName = (customer: Customer) => (customer.status === "deleted" ? "Silinmiş hesap" : customer.name || "Adsız müşteri");

const StatusBadges = ({ customer }: { customer: Customer }) => (
  <span className="flex flex-wrap gap-1.5">
    {customer.online && <Badge tone="ok">Online</Badge>}
    <Badge tone={statusTone[customer.status]}>{statusLabel[customer.status]}</Badge>
    {customer.ipBlocked && <Badge tone="danger">IP engelli</Badge>}
  </span>
);

const Stat = ({ name, label, value, icon: Icon }: { name: keyof Counts; label: string; value: number; icon: typeof UserRound }) => (
  <div className="rounded-xl border border-line bg-canvas p-4">
    <p className="flex items-center gap-2 text-xs font-medium text-muted">
      <Icon className="size-3.5" aria-hidden />
      {label}
    </p>
    <p data-stat={name} className="mt-2 font-display text-2xl font-bold tabular-nums">
      {value}
    </p>
  </div>
);

const ServerRequired = () => (
  <>
    <AdminPageHeader title="Müşteriler" />
    <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
      Müşteri hesapları kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
    </EmptyState>
  </>
);

/* --------------------------------- List ---------------------------------- */

const CustomerList = () => {
  const [data, setData] = useState<{ customers: Customer[]; counts: Counts } | null>(null);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<Filter>("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    apiGet<{ customers: Customer[]; counts: Counts }>("admin/customers")
      .then(setData)
      .catch((reason) => setError(errorText(reason)));
  }, []);

  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("tr");
    const digits = query.replace(/\D/g, "").replace(/^0/, "");
    return (data?.customers ?? []).filter((customer) => {
      if (filter === "online" && !customer.online) return false;
      if (filter && filter !== "online" && customer.status !== filter) return false;
      if (!needle) return true;
      return (
        customer.name.toLocaleLowerCase("tr").includes(needle) ||
        (customer.email ?? "").includes(needle) ||
        (digits.length >= 3 && customer.phone.replace(/\D/g, "").includes(digits))
      );
    });
  }, [data, filter, query]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!data) return <LoadingBlock />;
  const { counts } = data;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat name="total" label="Kayıtlı" value={counts.total} icon={UserRound} />
        <Stat name="online" label="Şu an online" value={counts.online} icon={Globe} />
        <Stat name="deleted" label="Hesabını silen" value={counts.deleted} icon={UserX} />
        <Stat name="banned" label="Yasaklı" value={counts.banned} icon={Ban} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          label="Duruma göre"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "", label: "Tümü", count: data.customers.length },
            { value: "online", label: "Online", count: counts.online },
            { value: "banned", label: "Yasaklı", count: counts.banned },
            { value: "deleted", label: "Silinmiş", count: counts.deleted },
          ]}
        />
        <label className="relative sm:w-72">
          <span className="sr-only">Ad, e-posta ya da telefonla ara</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ad, e-posta, telefon" className={inputClass(false, "pl-9")} />
        </label>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={UserRound} title={data.customers.length === 0 ? "Henüz kayıtlı müşteri yok" : "Bu filtreye uyan müşteri yok"}>
          {data.customers.length === 0 ? "Siteden kayıt olan müşteriler burada listelenir." : "Filtreyi ya da aramayı değiştir."}
        </EmptyState>
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {shown.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/yonetim/musteriler/?id=${customer.id}`}
                  className="grid gap-2 px-5 py-3.5 transition-colors hover:bg-surface md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"
                >
                  <span className="min-w-0">
                    <span className={cn("block truncate font-semibold", customer.status === "deleted" && "text-muted")}>{displayName(customer)}</span>
                    <span className="block text-xs text-subtle">
                      Kayıt {formatDateTime(customer.createdAt)} · {customer.records} kayıt
                    </span>
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block truncate">{customer.email ?? "—"}</span>
                    <span className="block text-xs text-muted tabular-nums">{customer.phone ? formatPhoneIntl(customer.phone) : "—"}</span>
                  </span>
                  <span className="text-xs text-muted">
                    {customer.deletedAt ? (
                      <>
                        Silindi <RelativeTime iso={customer.deletedAt} />
                      </>
                    ) : customer.lastSeenAt ? (
                      <>
                        Son görülme <RelativeTime iso={customer.lastSeenAt} />
                      </>
                    ) : (
                      "Hiç görülmedi"
                    )}
                  </span>
                  <StatusBadges customer={customer} />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
};

/* -------------------------------- Detail --------------------------------- */

const IP_OPTIONS = [
  { days: 1, label: "1 gün" },
  { days: 7, label: "7 gün" },
  { days: 30, label: "30 gün" },
  { days: 0, label: "Süresiz" },
] as const;

type Pending = "ban" | "unban" | "ip" | null;

const Info = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-subtle">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium break-words">{children}</dd>
  </div>
);

const CustomerDetail = ({ id }: { id: string }) => {
  const toast = useToast();
  const [data, setData] = useState<{ customer: Customer; records: CustomerRecord[] } | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<Pending>(null);
  const [days, setDays] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  const load = useCallback(() => {
    apiGet<{ customer: Customer; records: CustomerRecord[] }>("admin/customer", { id })
      .then(setData)
      .catch((reason) => setError(errorText(reason)));
  }, [id]);
  useEffect(load, [load]);

  const act = (route: string, body: Record<string, unknown>, message: string) => {
    setBusy(true);
    setActionError(undefined);
    apiPost<{ customer: Customer }>(route, body)
      .then(({ customer }) => {
        setData((current) => (current ? { ...current, customer } : current));
        setPending(null);
        toast(message);
      })
      .catch((reason) => setActionError(errorText(reason)))
      .finally(() => setBusy(false));
  };

  const back = (
    <Link href="/yonetim/musteriler/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      Müşteriler
    </Link>
  );
  if (error)
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Notice tone="danger">{error}</Notice>
      </div>
    );
  if (!data) return <LoadingBlock />;
  const { customer, records } = data;
  const deleted = customer.status === "deleted";
  const close = () => {
    if (busy) return;
    setPending(null);
    setActionError(undefined);
  };

  return (
    <div className="flex flex-col gap-5">
      {back}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">{displayName(customer)}</h1>
          <div className="mt-2">
            <StatusBadges customer={customer} />
          </div>
        </div>
        {!deleted && (
          <div className="flex flex-wrap gap-2">
            {customer.status === "banned" ? (
              <Button size="sm" variant="secondary" onClick={() => setPending("unban")}>
                Yasağı kaldır
              </Button>
            ) : (
              <Button size="sm" variant="secondary" className="border-danger/40 text-danger hover:border-danger hover:bg-danger/10" onClick={() => setPending("ban")}>
                <Ban className="size-4" aria-hidden />
                Yasakla
              </Button>
            )}
            {customer.ipBlocked ? (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => act("admin/ip-unblock", { id: customer.id }, "IP engeli kaldırıldı")}>
                <ShieldOff className="size-4" aria-hidden />
                IP engelini kaldır
              </Button>
            ) : (
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => setPending("ip")}>
                <Globe className="size-4" aria-hidden />
                IP&apos;yi engelle
              </Button>
            )}
          </div>
        )}
      </div>

      <Panel title="Kayıt bilgileri">
        <dl className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Ad soyad">{deleted ? "—" : customer.name}</Info>
          <Info label="E-posta">{customer.email ?? "—"}</Info>
          <Info label="Telefon">{customer.phone ? formatPhoneIntl(customer.phone) : "—"}</Info>
          <Info label="Kayıt tarihi">{formatDateTime(customer.createdAt)}</Info>
          <Info label="Son giriş">{customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : "—"}</Info>
          {customer.deletedAt && <Info label="Silinme tarihi">{formatDateTime(customer.deletedAt)}</Info>}
          <Info label="Son görülme">{customer.lastSeenAt ? <RelativeTime iso={customer.lastSeenAt} /> : "—"}</Info>
        </dl>
        {deleted && (
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            Müşteri hesabını kendisi sildi. Kişisel bilgileri silindi; teklif ve talepleri işlem geçmişi için adsız olarak duruyor.
          </p>
        )}
      </Panel>

      <Panel title={`Siteyle etkileşimleri (${records.length})`}>
        {records.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Bu müşterinin kaydı yok.</p>
        ) : (
          <ol className="divide-y divide-line">
            {records.map((record) => (
              <li key={`${record.kind}-${record.id}`} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-xs text-subtle">{kindLabel[record.kind]}</p>
                  <Link href={recordHref(record)} className="block truncate text-sm font-semibold underline-offset-4 hover:underline">
                    {record.title || "Başlıksız"}
                  </Link>
                </div>
                <RelativeTime iso={record.createdAt} className="shrink-0 text-xs text-muted" />
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Dialog open={pending === "ban"} onClose={close} title="Müşteriyi yasakla" size="sm">
        <div className="flex flex-col gap-4 text-sm leading-relaxed">
          <p>
            {customer.name} yasaklandığında açık oturumları kapanır. Bu e-posta adresi ve telefon numarası ile bir daha
            kayıt olunamaz ve giriş yapılamaz. Yasağı istediğin zaman kaldırabilirsin.
          </p>
          {actionError && <Notice tone="danger">{actionError}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={close}>
              Vazgeç
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => act("admin/customer-ban", { id: customer.id }, "Müşteri yasaklandı")}>
              Yasakla
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={pending === "unban"} onClose={close} title="Yasağı kaldır" size="sm">
        <div className="flex flex-col gap-4 text-sm leading-relaxed">
          <p>{customer.name} bu e-posta adresi ve telefon numarasıyla yeniden giriş yapabilir.</p>
          {actionError && <Notice tone="danger">{actionError}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={close}>
              Vazgeç
            </Button>
            <Button disabled={busy} onClick={() => act("admin/customer-unban", { id: customer.id }, "Yasak kaldırıldı")}>
              Yasağı kaldır
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={pending === "ip"} onClose={close} title="IP'yi engelle" size="sm">
        <div className="flex flex-col gap-4 text-sm leading-relaxed">
          <p>Müşterinin son bağlandığı adresten siteye erişim engellenir. Yönetim paneli bu engelden etkilenmez.</p>
          <Notice tone="warn">
            Aynı IP&apos;yi başka müşteriler de paylaşıyor olabilir: mobil hatlar, ev ve iş yeri ağları çoğu zaman tek
            adresten çıkar. Bu yüzden son çare olarak ve mümkünse kısa süreyle kullan.
          </Notice>
          <fieldset>
            <legend className="text-xs font-medium text-muted">Süre</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {IP_OPTIONS.map((option) => (
                <label
                  key={option.days}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                    days === option.days ? "border-fg bg-raised" : "border-line hover:border-line-strong",
                  )}
                >
                  <input type="radio" name="ip-days" className="sr-only" checked={days === option.days} onChange={() => setDays(option.days)} />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          {actionError && <Notice tone="danger">{actionError}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={close}>
              Vazgeç
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => act("admin/ip-block", { id: customer.id, days }, "IP engellendi")}>
              Engelle
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

export const AdminCustomers = () => {
  const id = useSearchParams().get("id");
  if (!serverMode) return <ServerRequired />;
  if (id) return <CustomerDetail key={id} id={id} />;
  return (
    <>
      <AdminPageHeader title="Müşteriler" description="Siteden kayıt olan müşteriler, hesabını silenler ve şu an online olanlar." />
      <CustomerList />
    </>
  );
};
