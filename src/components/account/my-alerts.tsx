"use client";

import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { formatPrice } from "@/lib/labels";
import { forgetAlert, readAlertKeys, useAlertKeysVersion } from "@/lib/my-alerts";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

type AlertView = {
  id: string;
  listingId: string;
  listingTitle: string;
  price: number | null;
  baseline: number;
  channel: "sms" | "mail";
};

const REMOVED = "Kaldırılan ilan";

/**
 * "Fiyat alarmlarım": the alerts this browser holds keys for, plus those of the signed-in phone (the server adds
 * them). Server build only; hidden while there are none.
 */
export const MyAlerts = ({ phone }: { phone: string }) => {
  const toast = useToast();
  const stored = useAlertKeysVersion();
  const [alerts, setAlerts] = useState<AlertView[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    let cancelled = false;
    const items = Object.entries(readAlertKeys()).map(([id, value]) => ({ id, key: value.key }));
    apiPost<{ alerts: AlertView[] }>("alerts/mine", { items })
      .then((result) => !cancelled && setAlerts(result.alerts))
      .catch(() => !cancelled && setAlerts([]));
    return () => {
      cancelled = true;
    };
  }, [stored, phone]);

  if (!serverMode || !alerts || alerts.length === 0) return null;

  const remove = async (alert: AlertView) => {
    setBusy(alert.id);
    try {
      const key = readAlertKeys()[alert.id]?.key ?? "";
      // An alert the server no longer has is simply forgotten here.
      await apiPost("alerts/remove", { id: alert.id, key }).catch((error) => {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      });
      setAlerts((current) => current?.filter((item) => item.id !== alert.id) ?? null);
      forgetAlert(alert.id);
      toast("Fiyat alarmı kaldırıldı");
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="fiyat-alarmlarim" aria-labelledby="alarmlarim" className="scroll-mt-32">
      <h2 id="alarmlarim" className="font-display text-2xl font-bold">
        Fiyat Alarmlarım
      </h2>
      <p className="mt-1 text-sm text-muted">İlanın fiyatı alarm fiyatının altına düşerse sana haber veririz.</p>
      <ul className="mt-5 flex flex-col gap-3">
        {alerts.map((alert) => (
          <li key={alert.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 gap-3">
              <BellRing className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                {alert.listingTitle === REMOVED ? (
                  <p className="font-display font-bold text-subtle">{REMOVED}</p>
                ) : (
                  <Link href={`/ilan/?id=${encodeURIComponent(alert.listingId)}`} className="line-clamp-2 font-display font-bold leading-snug underline-offset-4 hover:underline">
                    {alert.listingTitle}
                  </Link>
                )}
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted tabular-nums">
                  <span>Alarm fiyatı: {formatPrice(alert.baseline)}</span>
                  <span>{alert.price === null ? "Yayında değil" : `Şu an: ${formatPrice(alert.price)}`}</span>
                  <span>{alert.channel === "sms" ? "SMS ile" : "E-postayla"}</span>
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="self-start border border-line sm:self-center"
              disabled={busy === alert.id}
              aria-label={`Alarmı kaldır: ${alert.listingTitle}`}
              onClick={() => void remove(alert)}
            >
              Kaldır
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
};
