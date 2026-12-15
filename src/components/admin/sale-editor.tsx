"use client";

import { CheckCircle2, Mail, Printer, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { localDate, saleChecklistLabel, type Sale, type SaleChecklist } from "@/lib/aftersale";
import { apiGet, apiPost, errorText } from "@/lib/api";
import { formatDateTime } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { Button } from "../ui/button";
import { Checkbox, Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { Panel } from "./admin-ui";

type Form = {
  name: string;
  phone: string;
  email: string;
  price: string;
  deliveredAt: string;
  warrantyDays: string;
  checklist: SaleChecklist;
  accessories: string;
  note: string;
};

const fromListing = (listing: Listing): Form => ({
  name: "",
  phone: "",
  email: "",
  price: String(listing.price),
  deliveredAt: localDate(),
  warrantyDays: String(listing.kzWarrantyDays ?? 30),
  checklist: { shown: false, reportReviewed: false, warrantyExplained: false },
  accessories: "",
  note: "",
});

const fromSale = (sale: Sale): Form => ({
  name: sale.name,
  phone: sale.phone,
  email: sale.email,
  price: String(sale.price),
  deliveredAt: sale.deliveredAt,
  warrantyDays: String(sale.warrantyDays),
  checklist: sale.checklist,
  accessories: sale.accessories,
  note: sale.note,
});

/**
 * Live site only, on a sold listing: who bought it, for how much, when it was handed over and what was checked
 * together. The sale is private; the buyer sees it in Hesabım when the address belongs to their account.
 */
export const SaleEditor = ({ listing }: { listing: Listing }) => {
  const toast = useToast();
  const [sale, setSale] = useState<Sale | null>(null);
  const [form, setForm] = useState<Form>(() => fromListing(listing));
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiGet<{ sale: Sale | null }>("admin/sale", { listingId: listing.id })
      .then(({ sale: found }) => {
        if (!live) return;
        setSale(found);
        if (found) setForm(fromSale(found));
      })
      .catch((reason) => {
        if (!live) return;
        setFailed(true);
        setError(`${errorText(reason)} Sayfayı yenileyip tekrar dene.`);
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [listing.id]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = (override: Partial<Form> = {}) => {
    const values = { ...form, ...override };
    const price = Number(values.price.replace(/\D/g, ""));
    const warrantyDays = Number(values.warrantyDays);
    if (!values.name.trim()) return setError("Alıcının adını yaz.");
    if (!values.price.trim() || !Number.isFinite(price)) return setError("Satış fiyatını yaz.");
    setSaving(true);
    setError(undefined);
    apiPost<{ sale: Sale }>("admin/sale", {
      listingId: listing.id,
      name: values.name,
      phone: values.phone,
      email: values.email,
      price,
      deliveredAt: values.deliveredAt,
      warrantyDays,
      checklist: values.checklist,
      accessories: values.accessories,
      note: values.note,
    })
      .then(({ sale: saved }) => {
        setSale(saved);
        setForm(fromSale(saved));
        toast("Satış kaydedildi");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setSaving(false));
  };

  return (
    <Panel title="Satış kaydı">
      <div className="flex flex-col gap-4 p-5">
        {!loaded ? (
          <p className="text-sm text-muted">Yükleniyor…</p>
        ) : (
          <>
            {sale ? (
              <div className="flex flex-col gap-1.5 rounded-lg bg-surface px-3.5 py-3 text-sm">
                <p className="font-mono text-xs font-semibold">{sale.number}</p>
                {sale.confirmedAt ? (
                  <p className="flex items-center gap-1.5 text-ok">
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                    Alıcı teslimi onayladı · {formatDateTime(sale.confirmedAt)}
                  </p>
                ) : sale.customer ? (
                  <p className="flex items-center gap-1.5 text-muted">
                    <UserRound className="size-4 shrink-0" aria-hidden />
                    Alıcı bu satışı hesabında görüyor; teslim onayı bekleniyor.
                  </p>
                ) : sale.email ? (
                  <p className="text-muted">
                    Bu e-postayla açılmış bir hesap yok. Alıcı aynı adresle kayıt olunca satış hesabına eklenir.
                  </p>
                ) : (
                  <p className="text-muted">E-posta yazılmadı: alıcı satışı Hesabım&apos;da göremez, yorum bırakamaz.</p>
                )}
                {sale.thanksAt && (
                  <p className="flex items-center gap-1.5 text-muted">
                    <Mail className="size-4 shrink-0" aria-hidden />
                    Teşekkür ve yorum e-postası gönderildi · {formatDateTime(sale.thanksAt)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted">
                Teslimde doldur. E-posta yazarsan alıcıya teşekkür ve yorum e-postası gider; o adresle hesabı varsa (ya da
                sonra açarsa) satışı Hesabım&apos;da görür, garanti talebi ve yorum bırakabilir. Bilgiler sitede görünmez.
              </p>
            )}
            {sale?.suggestion && (
              <Notice tone="info" title="Bu telefonla kayıtlı bir hesap var">
                <span className="flex flex-col items-start gap-2">
                  <span>
                    {sale.suggestion.name} · {sale.suggestion.email}. Alıcı bu kişiyse satışı hesabına bağla; teşekkür e-postası bu adrese gider.
                  </span>
                  <Button size="sm" variant="secondary" disabled={saving} onClick={() => save({ email: sale.suggestion!.email })}>
                    Bu hesaba bağla
                  </Button>
                </span>
              </Notice>
            )}
            <Field label="Alıcının adı">
              {(props) => (
                <input {...props} maxLength={80} autoComplete="off" value={form.name} onChange={(event) => set("name", event.target.value)} className={inputClass(false)} />
              )}
            </Field>
            <Field label="Alıcının telefonu" optional>
              {(props) => (
                <input {...props} type="tel" inputMode="tel" autoComplete="off" value={form.phone} onChange={(event) => set("phone", event.target.value)} className={inputClass(false)} />
              )}
            </Field>
            <Field label="Alıcının e-postası" optional hint="Teşekkür ve yorum e-postası buraya gider. Hesabındaki adresle aynıysa satış Hesabım'a düşer.">
              {(props) => (
                <input {...props} type="email" autoComplete="off" value={form.email} onChange={(event) => set("email", event.target.value)} className={inputClass(false)} />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Satış fiyatı (₺)">
                {(props) => (
                  <input {...props} inputMode="numeric" value={form.price} onChange={(event) => set("price", event.target.value)} className={inputClass(false, "tabular-nums")} />
                )}
              </Field>
              <Field label="Teslim tarihi">
                {(props) => (
                  <input {...props} type="date" max={localDate()} value={form.deliveredAt} onChange={(event) => set("deliveredAt", event.target.value)} className={inputClass(false)} />
                )}
              </Field>
            </div>
            <Field label="Garanti">
              {(props) => (
                <select {...props} value={form.warrantyDays} onChange={(event) => set("warrantyDays", event.target.value)} className={inputClass(false)}>
                  <option value="30">1 ay Kurozen garantisi</option>
                  <option value="0">Garantisiz (olduğu gibi)</option>
                  {form.warrantyDays !== "30" && form.warrantyDays !== "0" && <option value={form.warrantyDays}>{form.warrantyDays} gün</option>}
                </select>
              )}
            </Field>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2 text-sm font-medium">Teslimde birlikte yapılanlar</legend>
              {(Object.keys(saleChecklistLabel) as Array<keyof SaleChecklist>).map((key) => (
                <Checkbox key={key} checked={form.checklist[key]} onChange={(checked) => set("checklist", { ...form.checklist, [key]: checked })}>
                  {saleChecklistLabel[key]}
                </Checkbox>
              ))}
            </fieldset>
            <Field label="Teslim edilen aksesuarlar" optional>
              {(props) => (
                <input {...props} maxLength={200} placeholder="Örn. kutu, güç kablosu" value={form.accessories} onChange={(event) => set("accessories", event.target.value)} className={inputClass(false)} />
              )}
            </Field>
            <Field label="Not" optional hint="Yalnızca panelde görünür.">
              {(props) => (
                <textarea {...props} rows={2} maxLength={500} value={form.note} onChange={(event) => set("note", event.target.value)} className={inputClass(false)} />
              )}
            </Field>
            {error && <Notice tone="danger">{error}</Notice>}
            <div className="flex flex-col gap-2">
              {/* A sale that could not be loaded is never overwritten with the blank form. */}
              <Button type="button" onClick={() => save()} disabled={saving || failed}>
                {saving ? "Kaydediliyor…" : "Satışı kaydet"}
              </Button>
              {sale && (
                <Link
                  href={`/yonetim/satis/?listingId=${encodeURIComponent(listing.id)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted hover:bg-surface hover:text-fg"
                >
                  <Printer className="size-4" aria-hidden />
                  Teslim tutanağını yazdır
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
};
