"use client";

import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Inbox,
  MessageSquareHeart,
  PackageOpen,
  PackageSearch,
  Plus,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { activityFeed, elapsed, inventory, isStale, pipeline, workQueue, type QueueItem } from "@/lib/admin";
import { resetDb, useDb } from "@/lib/client-store";
import { formatDateTime, formatPrice, offerStatuses, offerStatusLabel } from "@/lib/labels";
import { clearPhotos } from "@/lib/photos";
import { offerStatusStyle } from "../offers/offer-status-style";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { LoadingBlock } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { LocalListingsImport } from "./admin-import";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { setServerSmsStatus, useServerMeta, type SmsStatus } from "@/lib/server-db";
import { Panel, RelativeTime, useNow } from "./admin-ui";

const kindMeta: Record<QueueItem["kind"], { label: string; icon: typeof Inbox }> = {
  teklif: { label: "Teklif", icon: Inbox },
  ilgi: { label: "İlgi", icon: MessageSquareHeart },
  talep: { label: "Talep", icon: PackageSearch },
};

const barColor: Record<string, string> = {
  inceleniyor: "bg-fg",
  "bilgi-bekleniyor": "bg-warn",
  "teklif-verildi": "bg-muted",
  "kabul-edildi": "bg-ok",
  reddedildi: "bg-danger",
};

const todayLabel = () =>
  new Intl.DateTimeFormat("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

const Stat = ({
  label,
  value,
  detail,
  href,
  tone,
}: {
  label: string;
  value: string | number;
  detail: string;
  href: string;
  tone?: "warn";
}) => (
  <Link
    href={href}
    className="group flex flex-col justify-between gap-3 rounded-xl border border-line bg-canvas p-4 sm:gap-4 sm:p-5 transition-colors hover:border-line-strong"
  >
    <span className="flex items-start justify-between gap-2 text-sm font-medium text-muted">
      {label}
      <ArrowRight
        className="mt-0.5 size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
        aria-hidden
      />
    </span>
    <span>
      <span className="block font-display text-[1.75rem] sm:text-[2rem] font-bold leading-none tabular-nums">
        {value}
      </span>
      <span className={cn("mt-2 block text-xs", tone === "warn" ? "font-semibold text-warn" : "text-subtle")}>
        {detail}
      </span>
    </span>
  </Link>
);

/**
 * SMS sign-in and texts on or off. Off (the default) means customers sign in with just their number;
 * it can only be switched on once config.php has the NetGSM details.
 */
const SmsSwitch = ({ status }: { status: SmsStatus }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmOn, setConfirmOn] = useState(false);
  const on = status.configured && status.on;

  const save = async (next: boolean) => {
    setBusy(true);
    try {
      const result = await apiPost<{ sms: SmsStatus }>("admin/sms-switch", { on: next });
      setServerSmsStatus(result.sms);
      toast(next ? "SMS açıldı: girişte kod istenecek" : "SMS kapatıldı: giriş yalnızca numarayla");
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(false);
      setConfirmOn(false);
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">SMS ile giriş ve bildirim</p>
          <p className="mt-0.5 text-xs leading-relaxed text-subtle">
            {on
              ? "Girişte SMS kodu isteniyor; durum değişikliklerinde SMS gidiyor."
              : status.configured
                ? "Kapalı. Müşteriler yalnızca numarayla giriş yapıyor, SMS gitmiyor."
                : "Kapalı. NetGSM bilgileri config.php'de yok; müşteriler numarayla giriş yapıyor."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="SMS ile giriş ve bildirim"
          disabled={busy || (!on && !status.configured)}
          title={!on && !status.configured ? "Önce config.php içine NetGSM bilgilerini gir" : undefined}
          onClick={() => (on ? void save(false) : setConfirmOn(true))}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            on ? "bg-ok" : "bg-line-strong",
          )}
        >
          <span
            aria-hidden
            className={cn("inline-block size-5 rounded-full bg-canvas shadow transition-transform", on ? "translate-x-5.5" : "translate-x-0.5")}
          />
        </button>
      </div>
      {status.changedBy && status.changedAt && (
        <p className="mt-2 text-[11px] text-subtle">
          Son değiştiren: {status.changedBy} · {formatDateTime(status.changedAt)}
        </p>
      )}
      <Dialog open={confirmOn} onClose={() => setConfirmOn(false)} title="SMS açılsın mı?" size="sm">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
          <li>Müşteriler girişte numaralarına gelen kodu yazacak.</li>
          <li>Teklif göndermek ve parça talebi bırakmak için giriş zorunlu olacak.</li>
          <li>Teklif durumu değişince doğrulanmış numaralara SMS gidecek (NetGSM ücretlendirir).</li>
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Açtıktan sonra kendi numaranla giriş yapıp kodun geldiğini dene. Gelmezse buradan hemen kapatabilirsin.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmOn(false)}>
            Vazgeç
          </Button>
          <Button disabled={busy} onClick={() => void save(true)}>
            SMS'i aç
          </Button>
        </div>
      </Dialog>
    </div>
  );
};

export const AdminOverview = () => {
  const meta = useServerMeta();
  const failedSms = meta?.notifications.filter((item) => item.channel === "sms" && item.status === "failed").length ?? 0;
  const db = useDb();
  const toast = useToast();
  const now = useNow();
  const [confirmReset, setConfirmReset] = useState(false);
  const data = useMemo(
    () =>
      db
        ? {
            queue: workQueue(db),
            feed: activityFeed(db, 8),
            counts: pipeline(db),
            stock: inventory(db),
          }
        : null,
    [db],
  );

  if (!db || !data) return <LoadingBlock />;
  const { queue, feed, counts, stock } = data;

  const offersInReview = queue.filter((item) => item.kind === "teklif");
  const openCustomers = queue.filter((item) => item.kind !== "teklif");
  const staleCount = queue.filter((item) => isStale(item.since, now)).length;
  const totalOffers = db.offers.length;

  const reset = async () => {
    await clearPhotos().catch(() => undefined);
    resetDb();
    setConfirmReset(false);
    toast("Demo verileri sıfırlandı");
  };

  return (
    <>
      <AdminPageHeader
        title="Genel bakış"
        description={`${todayLabel()} · ${queue.length === 0 ? "Bekleyen iş yok." : `${queue.length} iş seni bekliyor${staleCount ? `, ${staleCount} tanesi 1 günden eski` : ""}.`}`}
        actions={
          <ButtonLink href="/yonetim/teklifler/?durum=inceleniyor" variant="secondary">
            İncelemeye başla
          </ButtonLink>
        }
      />

      <div className="mb-6 empty:hidden">
        <LocalListingsImport />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="İncelenecek teklif"
          value={counts.inceleniyor}
          detail={offersInReview[0] ? `En uzun bekleme: ${elapsed(offersInReview[0].since, now)}` : "Sıra boş"}
          href="/yonetim/teklifler/?durum=inceleniyor"
          tone={offersInReview[0] && isStale(offersInReview[0].since, now) ? "warn" : undefined}
        />
        <Stat
          label="Satıcıdan bilgi bekleniyor"
          value={counts["bilgi-bekleniyor"]}
          detail="Yanıt gelince sıraya döner"
          href="/yonetim/teklifler/?durum=bilgi-bekleniyor"
        />
        <Stat
          label="Yayındaki ilan"
          value={stock.live}
          detail={stock.live ? `Toplam ${formatPrice(stock.liveValue)}` : "Yayında ilan yok"}
          href="/yonetim/ilanlar/?durum=yayinda"
        />
        <Stat
          label="Açık müşteri talebi"
          value={openCustomers.length}
          detail={`${queue.filter((item) => item.kind === "ilgi").length} ilgi · ${queue.filter((item) => item.kind === "talep").length} parça talebi`}
          href={queue.some((item) => item.kind === "ilgi") ? "/yonetim/ilgi/" : "/yonetim/talepler/"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Sıradaki işler" action={<span className="text-xs text-subtle">En eski en üstte</span>}>
          {queue.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <CheckCircle2 className="size-7 text-ok" strokeWidth={1.75} aria-hidden />
              <p className="mt-3 font-display font-bold">Bekleyen iş yok</p>
              <p className="mt-1 text-sm text-muted">
                Yeni teklif, ilgi ya da parça talebi geldiğinde burada sıralanır.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {queue.slice(0, 8).map((item) => {
                const meta = kindMeta[item.kind];
                return (
                  <li key={`${item.kind}-${item.id}`}>
                    <Link
                      href={item.href}
                      className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised">
                        <meta.icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{item.title}</span>
                        <span className="block truncate text-xs text-subtle">
                          {meta.label} · {item.detail}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted">
                        <span className="sr-only">Bekleme: </span>
                        <RelativeTime iso={item.since} mode="waiting" />
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {queue.length > 8 && (
            <p className="border-t border-line px-5 py-3 text-xs text-subtle">+{queue.length - 8} iş daha</p>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel
            title="Teklif hattı"
            action={<span className="text-xs tabular-nums text-subtle">{totalOffers} teklif</span>}
          >
            <div className="p-5">
              <div
                className="flex h-2.5 overflow-hidden rounded-full bg-raised"
                role="img"
                aria-label={offerStatuses.map((status) => `${offerStatusLabel[status]} ${counts[status]}`).join(", ")}
              >
                {totalOffers > 0 &&
                  offerStatuses.map((status) =>
                    counts[status] ? (
                      <span
                        key={status}
                        className={barColor[status]}
                        style={{
                          width: `${(counts[status] / totalOffers) * 100}%`,
                        }}
                      />
                    ) : null,
                  )}
              </div>
              <ul className="mt-4 flex flex-col gap-0.5">
                {offerStatuses.map((status) => {
                  const style = offerStatusStyle[status];
                  return (
                    <li key={status}>
                      <Link
                        href={`/yonetim/teklifler/?durum=${status}`}
                        className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-surface"
                      >
                        <style.icon className={cn("size-4", style.text)} aria-hidden />
                        <span className="flex-1 text-muted">{offerStatusLabel[status]}</span>
                        <span className="font-semibold tabular-nums">{counts[status]}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Panel>

          <Panel
            title="Stok"
            action={
              <Link href="/yonetim/stok/" className="text-xs font-semibold hover:underline">
                Parça bazında gör
              </Link>
            }
          >
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-line">
              {[
                {
                  label: "Yayında",
                  value: stock.live,
                  href: "/yonetim/ilanlar/?durum=yayinda",
                },
                {
                  label: "Taslak",
                  value: stock.drafts,
                  href: "/yonetim/ilanlar/?durum=taslak",
                },
                {
                  label: "Satıldı",
                  value: stock.sold,
                  href: "/yonetim/ilanlar/?durum=satildi",
                },
                {
                  label: "Fotoğrafsız",
                  value: stock.withoutPhotos,
                  href: "/yonetim/ilanlar/",
                  warn: stock.withoutPhotos > 0,
                },
              ].map((item) => (
                <div key={item.label} className="bg-canvas">
                  <Link href={item.href} className="flex flex-col px-5 py-4 transition-colors hover:bg-surface">
                    <dt className="text-xs text-subtle">{item.label}</dt>
                    <dd className={cn("mt-1 font-display text-xl font-bold tabular-nums", item.warn && "text-warn")}>
                      {item.value}
                    </dd>
                  </Link>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Son hareketler">
          {feed.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted">Henüz hareket yok.</p>
          ) : (
            <ol className="divide-y divide-line">
              {feed.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex items-baseline gap-4 px-5 py-3 transition-colors hover:bg-surface"
                  >
                    <span className="w-24 shrink-0 text-xs text-subtle">
                      <RelativeTime iso={item.at} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-sm font-semibold">{item.text}</span>
                      <span className="block truncate text-xs text-muted">{item.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Kısa yollar">
          <div className="flex flex-col gap-2 p-5">
            <ButtonLink href="/yonetim/ilan/" variant="secondary" className="justify-start">
              <Plus className="size-4" aria-hidden />
              Yeni ilan oluştur
            </ButtonLink>
            <ButtonLink href="/yonetim/teklifler/?durum=inceleniyor" variant="secondary" className="justify-start">
              <Inbox className="size-4" aria-hidden />
              İncelenecek teklifler
            </ButtonLink>
            <ButtonLink href="/yonetim/ilanlar/?durum=taslak" variant="secondary" className="justify-start">
              <PackageOpen className="size-4" aria-hidden />
              Taslak ilanlar
            </ButtonLink>
          </div>
          {serverMode && meta && (
            <div className="border-t border-line p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Bildirimler</p>
              {meta.smsStatus && <SmsSwitch status={meta.smsStatus} />}
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                <li className="flex items-center justify-between gap-3">
                  <span className="text-muted">Yöneticiye e-posta</span>
                  <span className={meta.mail ? "font-semibold text-ok" : "text-subtle"}>{meta.mail ? "Açık" : "Ayarlanmadı"}</span>
                </li>
              </ul>
              {failedSms > 0 && (
                <p className="mt-2 text-xs text-danger">Son kayıtlarda {failedSms} SMS gönderilemedi.</p>
              )}
              <Link href="/yonetim/kullanicilar/" className="mt-2 inline-block text-xs font-semibold text-fg underline-offset-2 hover:underline">
                Bildirim e-postanı ayarla
              </Link>
            </div>
          )}
          {!serverMode && (
          <div className="border-t border-dashed border-line-strong p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Demo araçları</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Tüm verileri bu tarayıcıdan silip örnek verileri yeniden yükler.
            </p>
            <Button variant="ghost" size="sm" className="mt-2 -ml-3" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="size-4" aria-hidden />
              Demo verilerini sıfırla
            </Button>
          </div>
          )}
        </Panel>
      </div>

      <Dialog open={confirmReset} onClose={() => setConfirmReset(false)} title="Demo verilerini sıfırla" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {db.offers.length} teklif, {db.listings.length} ilan, {db.interests.length} ilgi bildirimi,{" "}
          {db.requests.length} parça talebi ve yüklenen tüm fotoğraflar bu tarayıcıdan silinecek; yerine örnek veriler
          yüklenecek. Bu işlem geri alınamaz.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmReset(false)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={() => void reset()}>
            Verileri sıfırla
          </Button>
        </div>
      </Dialog>
    </>
  );
};
