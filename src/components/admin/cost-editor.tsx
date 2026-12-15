"use client";

import { Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorText } from "@/lib/api";
import type { ListingCost } from "@/lib/business";
import { useDb } from "@/lib/client-store";
import type { Listing } from "@/lib/types";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { Panel } from "./admin-ui";

const number = new Intl.NumberFormat("tr-TR");

/** "8.000", "8000 ₺" → 8000; empty → null; anything else → NaN. 0 is a real amount (a trade-in, a gift). */
const amount = (text: string) => {
  const cleaned = text.replace(/[₺\s.]/g, "");
  if (cleaned === "") return null;
  return /^\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
};

/**
 * Live site only: what the device cost (purchase and extra costs). Saved on its own, in a table the site never
 * reads; feeds the gross profit on "Raporlar".
 */
export const CostEditor = ({ listing }: { listing: Listing }) => {
  const toast = useToast();
  const db = useDb();
  const [form, setForm] = useState({ purchase: "", extra: "", note: "" });
  const [sourceOfferId, setSourceOfferId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    Promise.all([apiGet<{ costs: ListingCost[] }>("admin/costs"), apiGet<{ device: { sourceOfferId: string | null } | null }>("admin/device", { id: listing.id })])
      .then(([{ costs }, { device }]) => {
        if (!live) return;
        const cost = costs.find((item) => item.listingId === listing.id);
        setForm(cost ? { purchase: cost.purchaseCost === null ? "" : number.format(cost.purchaseCost), extra: cost.extraCost ? number.format(cost.extraCost) : "", note: cost.note } : { purchase: "", extra: "", note: "" });
        setSourceOfferId(device?.sourceOfferId ?? null);
      })
      .catch((reason) => {
        if (!live) return;
        setFailed(true);
        setError(errorText(reason));
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [listing.id]);

  const purchase = amount(form.purchase);
  const extra = amount(form.extra) ?? 0;
  const source = sourceOfferId ? db?.offers.find((offer) => offer.id === sourceOfferId) : undefined;
  const paid = source?.status === "kabul-edildi" && source.quotedPrice ? source.quotedPrice : null;
  const profit = purchase !== null && Number.isFinite(purchase) && Number.isFinite(extra) ? listing.price - purchase - extra : null;

  const save = () => {
    if (Number.isNaN(purchase) || Number.isNaN(extra)) return setError("Tutarları kuruşsuz, rakamla yaz (örn. 8.000).");
    setSaving(true);
    setError(undefined);
    apiPost<{ cost: ListingCost | null }>("admin/cost", { listingId: listing.id, purchaseCost: purchase, extraCost: extra, note: form.note })
      .then(({ cost }) => toast(cost ? "Maliyet kaydedildi" : "Maliyet kaldırıldı"))
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setSaving(false));
  };

  return (
    <Panel title="Maliyet (gizli)">
      <div className="flex flex-col gap-4 p-5">
        <p className="flex gap-2 text-xs leading-relaxed text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Sitede hiçbir yerde görünmez. Raporlar&rsquo;daki brüt kâr bundan hesaplanır.
        </p>
        {!loaded ? (
          <p className="text-sm text-muted">Yükleniyor…</p>
        ) : (
          <>
            <Field label="Alış maliyeti (₺)" hint="Takastan ya da hediye geldiyse 0 yaz; bilmiyorsan boş bırak.">
              {(props) => (
                <input {...props} inputMode="numeric" autoComplete="off" value={form.purchase} onChange={(event) => setForm({ ...form, purchase: event.target.value })} className={inputClass(false, "tabular-nums")} />
              )}
            </Field>
            {paid !== null && form.purchase === "" && (
              <p className="-mt-2 text-sm text-muted">
                Kaynak teklifte ödenen: <span className="tabular-nums">{number.format(paid)} ₺</span>{" "}
                <button type="button" onClick={() => setForm({ ...form, purchase: number.format(paid) })} className="font-semibold text-fg underline underline-offset-4">
                  Bunu kullan
                </button>
              </p>
            )}
            <Field label="Ek masraf (₺)" hint="Tamir, parça, temizlik gibi." optional>
              {(props) => (
                <input {...props} inputMode="numeric" autoComplete="off" value={form.extra} onChange={(event) => setForm({ ...form, extra: event.target.value })} className={inputClass(false, "tabular-nums")} />
              )}
            </Field>
            <Field label="Not" optional>
              {(props) => <input {...props} maxLength={200} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className={inputClass(false)} />}
            </Field>
            {profit !== null && (
              <p className="text-sm">
                <span className="text-muted">İlan fiyatından satılırsa brüt kâr: </span>
                <strong className={profit < 0 ? "tabular-nums text-danger" : "tabular-nums"}>{number.format(profit)} ₺</strong>
              </p>
            )}
            {error && (
              <Notice tone="danger" live>
                {error}
              </Notice>
            )}
            <Button size="sm" onClick={save} disabled={saving || failed} className="self-start">
              {saving ? "Kaydediliyor…" : "Maliyeti kaydet"}
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
};
