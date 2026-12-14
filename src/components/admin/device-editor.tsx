"use client";

import { AlertTriangle, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorText } from "@/lib/api";
import { useDb } from "@/lib/client-store";
import { formatDate, listingStatusLabel } from "@/lib/labels";
import type { ListingStatus } from "@/lib/types";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { Panel } from "./admin-ui";

type Device = { listingId: string; serial: string; acquiredAt: string | null; sourceOfferId: string | null; notes: string };
type Duplicate = { listingId: string; title: string | null; status: string; soldAt: string | null };

const blank = { serial: "", acquiredAt: "", sourceOfferId: "", notes: "" };

/**
 * Live site only: the private side of the device (serial number, purchase). Saved on its own, never in the listing.
 * The site shows only the last four characters of the serial number, in the device passport.
 */
export const DeviceEditor = ({ listingId }: { listingId: string }) => {
  const toast = useToast();
  const db = useDb();
  const [form, setForm] = useState(blank);
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    apiGet<{ device: Device | null; duplicates: Duplicate[] }>("admin/device", { id: listingId })
      .then(({ device, duplicates: found }) => {
        if (!live) return;
        setForm(device ? { serial: device.serial, acquiredAt: device.acquiredAt ?? "", sourceOfferId: device.sourceOfferId ?? "", notes: device.notes } : blank);
        setDuplicates(found);
      })
      .catch((reason) => live && setError(errorText(reason)))
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [listingId]);

  const save = () => {
    setSaving(true);
    setError(undefined);
    apiPost<{ device: Device | null }>("admin/device", {
      listingId,
      serial: form.serial,
      acquiredAt: form.acquiredAt || null,
      sourceOfferId: form.sourceOfferId || null,
      notes: form.notes,
    })
      .then(() => apiGet<{ duplicates: Duplicate[] }>("admin/device", { id: listingId }))
      .then(({ duplicates: found }) => {
        setDuplicates(found);
        toast("Cihaz bilgisi kaydedildi");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setSaving(false));
  };

  const offers = (db?.offers ?? []).filter((offer) => offer.status === "kabul-edildi" || offer.id === form.sourceOfferId);

  return (
    <Panel title="Cihaz bilgisi (gizli)">
      <div className="flex flex-col gap-4 p-5">
        <p className="flex gap-2 text-xs leading-relaxed text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Sitede yalnızca seri numarasının son 4 hanesi cihaz pasaportunda görünür. Aynı seri numarası başka bir ilanda
          varsa cihazın geçmişi birleşir.
        </p>
        {!loaded ? (
          <p className="text-sm text-muted">Yükleniyor…</p>
        ) : (
          <>
            <Field label="Seri numarası" hint="Boş bırakıp kaydedersen cihaz bilgisi silinir.">
              {(props) => (
                <input
                  {...props}
                  maxLength={64}
                  autoComplete="off"
                  value={form.serial}
                  onChange={(event) => setForm({ ...form, serial: event.target.value })}
                  className={inputClass(false, "font-mono")}
                />
              )}
            </Field>
            <Field label="Alış tarihi" optional>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.acquiredAt}
                  onChange={(event) => setForm({ ...form, acquiredAt: event.target.value })}
                  className={inputClass(false)}
                />
              )}
            </Field>
            <Field label="Hangi tekliften alındı" optional>
              {(props) => (
                <select {...props} value={form.sourceOfferId} onChange={(event) => setForm({ ...form, sourceOfferId: event.target.value })} className={inputClass(false)}>
                  <option value="">Seçilmedi</option>
                  {offers.map((offer) => (
                    <option key={offer.id} value={offer.id}>
                      {offer.number} · {offer.fields.title}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Not" optional>
              {(props) => (
                <textarea
                  {...props}
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  className={inputClass(false, "min-h-0 py-2.5")}
                />
              )}
            </Field>
            {duplicates.length > 0 && (
              <Notice tone="warn" title="Bu cihaz daha önce de bizdeydi">
                <ul className="mt-1 flex flex-col gap-1">
                  {duplicates.map((other) => (
                    <li key={other.listingId}>
                      {other.title === null ? (
                        "Silinmiş bir ilan"
                      ) : (
                        <Link href={`/yonetim/ilan/?id=${other.listingId}`} className="font-semibold underline underline-offset-4">
                          {other.title}
                        </Link>
                      )}
                      {" · "}
                      {listingStatusLabel[other.status as ListingStatus] ?? other.status}
                      {other.soldAt && ` · ${formatDate(other.soldAt)} satıldı`}
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            {error && (
              <Notice tone="danger">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="size-4" aria-hidden />
                  {error}
                </span>
              </Notice>
            )}
            <Button variant="secondary" disabled={saving} onClick={save}>
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Cihaz bilgisini kaydet
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
};
