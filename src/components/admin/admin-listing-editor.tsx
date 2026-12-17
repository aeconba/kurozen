"use client";

import { ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Circle, Eye, FileX, Heart, Images, Plus, ScanSearch, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { matchingRequests, newId, saveListing } from "@/lib/domain";
import { useListingStat } from "@/lib/listing-stats";
import {
  categoryGroups,
  categoryLabel,
  conditionLabel,
  conditions,
  formatDateTime,
  formatPrice,
  listingStatusLabel,
  listingStatuses,
} from "@/lib/labels";
import { removePhotos, uploadListingPhotos } from "@/lib/photos";
import { serverMode } from "@/lib/api";
import type { Inspection, Listing, ListingCategory, ListingCondition, ListingSpec, ListingStatus, Photo } from "@/lib/types";
import { DEFAULT_WARRANTY_DAYS } from "@/lib/inspection";
import { currentAdmin } from "@/lib/admin-session";
import { cleanInspection, InspectionEditor, inspectionErrors } from "./inspection-editor";
import { PriceData } from "./price-data";
import { SaleEditor } from "./sale-editor";
import { DeviceEditor } from "./device-editor";
import { CostEditor } from "./cost-editor";
import { parsePrice, validateListingDraft } from "@/lib/validation";
import { attributeErrors, fromAttributeDraft, toAttributeDraft, type AttributeDraft } from "@/lib/attributes";
import { ListingCard } from "../listings/listing-card";
import { ShareDialog } from "../listings/share-dialog";
import { PhotoPicker } from "../offers/photo-picker";
import { SampleBadge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Checkbox, Field } from "../ui/field";
import { AdminPageHeader } from "./admin-shell";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { withBase } from "@/lib/base-path";
import { Kbd, Panel } from "./admin-ui";
import { AttributeFields } from "./attribute-fields";
import { CatalogFillDialog, CatalogMatch, type FillStart } from "./catalog-fill";
import { InstagramStudio } from "./instagram-studio";
import { useServerMeta } from "@/lib/server-db";
import { canNotifyRequest } from "@/lib/part-found";
import { NotifyButton, usePartFoundSent } from "./admin-part-found";

type Draft = {
  title: string;
  category: ListingCategory;
  condition: ListingCondition;
  price: string;
  summary: string;
  description: string;
  specs: ListingSpec[];
  photos: Photo[];
  status: ListingStatus;
  featured: boolean;
  brand: string;
  hasBox: boolean;
  hasInvoice: boolean;
  warranty: boolean;
  attributes: AttributeDraft;
  inspection: Inspection | null;
  warrantyDays: number;
};

const toDraft = (listing?: Listing): Draft => ({
  title: listing?.title ?? "",
  category: listing?.category ?? "hazir-sistem",
  condition: listing?.condition ?? "iyi",
  price: listing ? listing.price.toLocaleString("tr-TR") : "",
  summary: listing?.summary ?? "",
  description: listing?.description ?? "",
  specs: listing?.specs.length ? listing.specs : [{ label: "", value: "" }],
  photos: listing?.photos ?? [],
  status: listing?.status ?? "taslak",
  featured: listing?.featured ?? false,
  brand: listing?.brand ?? "",
  hasBox: listing?.hasBox ?? false,
  hasInvoice: listing?.hasInvoice ?? false,
  warranty: listing?.warranty ?? false,
  attributes: toAttributeDraft(listing?.attributes),
  inspection: listing?.inspection ?? null,
  // Every sale carries the Kurozen warranty unless the listing says it is sold as is.
  warrantyDays: listing?.kzWarrantyDays ?? DEFAULT_WARRANTY_DAYS,
});

/** Brand as typed, tidied; commas would break the filter link, so they become spaces. */
const cleanBrand = (brand: string) => brand.replace(/,/g, " ").trim().replace(/\s+/g, " ").slice(0, 40) || undefined;

/** Marka with the brands already used as suggestions, so "Asus" and "ASUS" stay one filter option. */
const BrandField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => {
  const db = useDb();
  const listId = useId();
  const used = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of db?.listings ?? []) {
      const brand = cleanBrand(item.brand ?? "");
      if (brand && !seen.has(brand.toLocaleLowerCase("tr"))) seen.set(brand.toLocaleLowerCase("tr"), brand);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, "tr"));
  }, [db]);
  return (
    <Field label="Marka" optional hint="Filtrede görünür. Örn. ASUS, Apple, Logitech">
      {(props) => (
        <>
          <input
            {...props}
            list={listId}
            maxLength={40}
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={inputClass(false)}
          />
          <datalist id={listId}>
            {used.map((brand) => (
              <option key={brand} value={brand} />
            ))}
          </datalist>
        </>
      )}
    </Field>
  );
};

const StatsPanel = ({ listingId }: { listingId: string }) => {
  const stats = useListingStat(listingId);
  return (
    <Panel title="İlgi">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-line">
        {[
          { label: "Görüntülenme", value: stats.views ?? "—", icon: Eye },
          { label: "Favoriye ekleyen", value: stats.favorites, icon: Heart },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-canvas px-5 py-4">
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <Icon className="size-3.5" aria-hidden />
              {label}
            </dt>
            <dd className="mt-1.5 font-display text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-line px-5 py-3 text-xs text-subtle">
        Favori sayısı ilan sayfasında herkese görünür (0 iken gösterilmez). Demo sürümde sayılar yalnızca bu tarayıcıdaki
        ziyaretlerden gelir.
      </p>
    </Panel>
  );
};

/** Open part requests this listing would answer, with a "part found" notice per request that SMS or e-mail can reach. */
const RequestsPanel = ({ listing }: { listing: Listing }) => {
  const db = useDb();
  const meta = useServerMeta();
  const sent = usePartFoundSent();
  const requests = db ? matchingRequests(db, listing) : [];
  if (requests.length === 0) return null;
  return (
    <Panel title={`Bu ilanı arayanlar (${requests.length})`}>
      <ul className="divide-y divide-line">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-col gap-2 px-5 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{request.part}</p>
              <p className="text-xs text-subtle">
                {request.name}
                {request.maxBudget !== null && ` · en fazla ${formatPrice(request.maxBudget)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canNotifyRequest(meta, request) && (
                <NotifyButton request={request} listingId={listing.id} sent={sent.get(`request:${request.id}|${listing.id}`)} />
              )}
              <Link href="/yonetim/talepler/" className="text-xs font-semibold text-muted underline-offset-2 hover:text-fg hover:underline">
                Talebi aç
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {!meta?.sms && (
        <p className="border-t border-line px-5 py-3 text-xs text-subtle">SMS ayarlanınca buradan tek tıkla haber verebilirsin.</p>
      )}
    </Panel>
  );
};

const Editor = ({ listing }: { listing?: Listing }) => {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(listing));
  const [shareOpen, setShareOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  // A new dialog per opening (session), so it starts from the chosen part or system each time.
  const [fill, setFill] = useState<{ session: number; start: FillStart; open: boolean }>({ session: 0, start: { kind: "choose", mode: "part" }, open: false });
  const [removed, setRemoved] = useState<Photo[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const errors = validateListingDraft({
    ...draft,
    photoCount: draft.photos.length,
  });
  const shown = attempted ? errors : {};
  // Details of the chosen category only; fields of a previous category stay in the form but are not saved.
  const attributes = fromAttributeDraft(draft.category, draft.attributes);
  const detailErrors = attributeErrors(draft.category, attributes);
  const hasDetailErrors = Object.keys(detailErrors).length > 0;
  const reportErrors = inspectionErrors(draft.inspection);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
  };

  const openFill = (start: FillStart) => setFill((current) => ({ session: current.session + 1, start, open: true }));
  const fillTarget = {
    title: draft.title,
    category: draft.category,
    brand: draft.brand,
    summary: draft.summary,
    description: draft.description,
    attributes: draft.attributes,
    specs: draft.specs,
  };

  const setSpec = (index: number, patch: Partial<ListingSpec>) =>
    set(
      "specs",
      draft.specs.map((spec, i) => (i === index ? { ...spec, ...patch } : spec)),
    );

  const moveSpec = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= draft.specs.length) return;
    const next = [...draft.specs];
    [next[index], next[target]] = [next[target]!, next[index]!];
    set("specs", next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0 || hasDetailErrors || reportErrors.length > 0 || saving) return;
    const id = listing?.id ?? newId("ilan");
    setSaving(true);
    setSaveError(undefined);
    try {
      // In the server build, photos added in this form are uploaded first; the listing then points at them.
      const photos = serverMode ? await uploadListingPhotos(draft.photos) : draft.photos;
      if (serverMode && photos !== draft.photos) {
        void removePhotos(draft.photos);
        setDraft((current) => ({ ...current, photos }));
      }
      const reportPhotos = draft.inspection
        ? serverMode
          ? await uploadListingPhotos(draft.inspection.photos)
          : draft.inspection.photos
        : [];
      if (serverMode && draft.inspection && reportPhotos !== draft.inspection.photos) {
        void removePhotos(draft.inspection.photos);
        setDraft((current) => (current.inspection ? { ...current, inspection: { ...current.inspection, photos: reportPhotos } } : current));
      }
      const inspection = cleanInspection(draft.inspection, reportPhotos);
      mutateDb(
        (db) =>
          saveListing(db, {
            id,
            now: new Date().toISOString(),
            input: {
              title: draft.title.trim(),
              category: draft.category,
              condition: draft.condition,
              price: parsePrice(draft.price) ?? 0,
              summary: draft.summary.trim(),
              description: draft.description.trim(),
              specs: draft.specs
                .filter((spec) => spec.label.trim() && spec.value.trim())
                .map((spec) => ({
                  label: spec.label.trim(),
                  value: spec.value.trim(),
                })),
              photos,
              status: draft.status,
              featured: draft.featured,
              brand: cleanBrand(draft.brand),
              hasBox: draft.hasBox || undefined,
              hasInvoice: draft.hasInvoice || undefined,
              warranty: draft.warranty || undefined,
              attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
              inspection,
              kzWarrantyDays: draft.warrantyDays,
            },
          }).db,
      );
      void removePhotos(removed);
      setRemoved([]);
      setDirty(false);
      toast(listing ? "İlan güncellendi" : "İlan oluşturuldu");
      if (!listing) router.replace(`/yonetim/ilan/?id=${id}`);
    } catch (problem) {
      setSaveError(problem instanceof Error ? problem.message : "Kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  const preview: Listing = {
    id: listing?.id ?? "onizleme",
    title: draft.title.trim() || "İlan başlığı",
    category: draft.category,
    condition: draft.condition,
    price: parsePrice(draft.price) ?? 0,
    summary: draft.summary,
    description: draft.description,
    specs: draft.specs.filter((spec) => spec.label.trim() && spec.value.trim()),
    photos: draft.photos,
    status: draft.status,
    featured: draft.featured,
    brand: cleanBrand(draft.brand),
    hasBox: draft.hasBox,
    hasInvoice: draft.hasInvoice,
    warranty: draft.warranty,
    attributes,
    inspection: cleanInspection(draft.inspection, draft.inspection?.photos ?? []),
    kzWarrantyDays: draft.warrantyDays,
    isSample: listing?.isSample ?? false,
    createdAt: listing?.createdAt ?? "",
    updatedAt: listing?.updatedAt ?? "",
    soldAt: listing?.soldAt ?? null,
  };

  const checklist = [
    { label: "Başlık", done: draft.title.trim() !== "" },
    { label: "Fiyat", done: parsePrice(draft.price) !== null },
    { label: "Kısa özet", done: draft.summary.trim() !== "" },
    { label: "En az bir fotoğraf", done: draft.photos.length > 0 },
    {
      label: "En az üç teknik özellik (önerilir)",
      done: preview.specs.length + Object.keys(attributes).length >= 3,
      optional: true,
    },
  ];

  const counter = (value: string, max: number) => (
    <span className={cn("tabular-nums", value.length > max * 0.9 ? "text-warn" : "text-subtle")}>
      {value.length}/{max}
    </span>
  );

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-6 pb-24">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href="/yonetim/ilanlar/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
            <ArrowLeft className="size-4" aria-hidden />
            İlanlar
          </Link>
          <h1 className="mt-3 flex flex-wrap items-center gap-3 font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">
            {listing ? "İlanı düzenle" : "Yeni ilan"}
            {listing?.isSample && <SampleBadge />}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {listing
              ? `Son kayıt: ${formatDateTime(listing.updatedAt)}`
              : "Kaydedince taslak olarak ya da doğrudan yayında oluşur."}
          </p>
        </div>
        <div className="flex gap-2">
          {listing && (
            <a
              href={withBase(`/ilan/?id=${listing.id}`)}
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-canvas px-4 font-display text-sm font-semibold hover:border-fg"
            >
              <Eye className="size-4" aria-hidden />
              Sitede önizle
              <span className="sr-only">(yeni sekme)</span>
            </a>
          )}
          {listing && (
            <IconButton label="Instagram Stüdyosu" onClick={() => setStudioOpen(true)} className="size-11 border border-line-strong bg-canvas">
              <Images className="size-4" aria-hidden />
            </IconButton>
          )}
          {listing && (
            <IconButton label="Bağlantıyı paylaş" onClick={() => setShareOpen(true)} className="size-11 border border-line-strong bg-canvas">
              <Share2 className="size-4" aria-hidden />
            </IconButton>
          )}
          <Button type="submit" disabled={saving} className="hidden sm:inline-flex">
            Kaydet
          </Button>
        </div>
        {listing && (
          <ShareDialog
            listing={listing}
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            onStudio={() => {
              setShareOpen(false);
              setStudioOpen(true);
            }}
          />
        )}
        {listing && <InstagramStudio listing={listing} open={studioOpen} unsaved={dirty} onClose={() => setStudioOpen(false)} />}
        {fill.session > 0 && (
          <CatalogFillDialog
            key={fill.session}
            open={fill.open}
            start={fill.start}
            target={fillTarget}
            onClose={() => setFill((current) => ({ ...current, open: false }))}
            onApply={(next, count) => {
              setDraft((current) => ({ ...current, ...next }));
              setDirty(true);
              setFill((current) => ({ ...current, open: false }));
              toast(`${count} alan katalogdan dolduruldu`);
            }}
          />
        )}
      </div>

      {saveError && (
        <Notice tone="danger" live>
          {saveError}
        </Notice>
      )}
      {attempted && (Object.keys(errors).length > 0 || hasDetailErrors || reportErrors.length > 0) && (
        <Notice tone="danger" title="Kaydetmeden önce düzelt" live>
          {[...Object.values(errors), ...(hasDetailErrors ? ["Ayrıntılarda düzeltilecek bilgi var."] : []), ...reportErrors].join(" ")}
        </Notice>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="Temel bilgiler"
            action={
              <Button variant="secondary" size="sm" onClick={() => openFill({ kind: "choose", mode: draft.category === "hazir-sistem" ? "system" : "part" })}>
                <ScanSearch className="size-4" aria-hidden />
                Katalogdan Doldur
              </Button>
            }
          >
            <div className="flex flex-col gap-5 p-5">
              <Field
                label="Başlık"
                error={shown.title}
                hint="Marka, model ve en önemli özellik. Örn. RTX 3070 8 GB, kutulu"
              >
                {(props) => (
                  <div className="relative">
                    <input
                      {...props}
                      maxLength={120}
                      value={draft.title}
                      onChange={(e) => set("title", e.target.value)}
                      className={inputClass(Boolean(shown.title), "pr-16")}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs">
                      {counter(draft.title, 120)}
                    </span>
                  </div>
                )}
              </Field>
              {!listing && <CatalogMatch title={draft.title} onFill={openFill} />}
              <div className="grid gap-5 sm:grid-cols-3">
                <Field label="Kategori">
                  {(props) => (
                    <select
                      {...props}
                      value={draft.category}
                      onChange={(e) => set("category", e.target.value as ListingCategory)}
                      className={inputClass(false, "h-11 py-0")}
                    >
                      {categoryGroups.map((group) => (
                        <optgroup key={group.id} label={group.label}>
                          {group.categories.map((category) => (
                            <option key={category} value={category}>
                              {categoryLabel[category]}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Kondisyon">
                  {(props) => (
                    <select
                      {...props}
                      value={draft.condition}
                      onChange={(e) => set("condition", e.target.value as ListingCondition)}
                      className={inputClass(false, "h-11 py-0")}
                    >
                      {conditions.map((condition) => (
                        <option key={condition} value={condition}>
                          {conditionLabel[condition]}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Fiyat (₺)" error={shown.price}>
                  {(props) => (
                    <input
                      {...props}
                      inputMode="numeric"
                      value={draft.price}
                      onChange={(e) => set("price", e.target.value)}
                      onBlur={() => {
                        const value = parsePrice(draft.price);
                        if (value)
                          setDraft((current) => ({
                            ...current,
                            price: value.toLocaleString("tr-TR"),
                          }));
                      }}
                      className={inputClass(Boolean(shown.price), "tabular-nums")}
                    />
                  )}
                </Field>
              </div>
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-start">
                <BrandField value={draft.brand} onChange={(value) => set("brand", value)} />
                <fieldset className="flex flex-col gap-2.5 sm:pt-7">
                  <legend className="sr-only">Ürün bilgisi</legend>
                  <Checkbox checked={draft.hasBox} onChange={(checked) => set("hasBox", checked)}>
                    Kutusu var
                  </Checkbox>
                  <Checkbox checked={draft.hasInvoice} onChange={(checked) => set("hasInvoice", checked)}>
                    Faturası var
                  </Checkbox>
                  <Checkbox checked={draft.warranty} onChange={(checked) => set("warranty", checked)}>
                    Üretici garantisi devam ediyor
                  </Checkbox>
                </fieldset>
              </div>
              <Field label="Kısa özet" hint="İlan kartında görünür, tek cümle." error={shown.summary}>
                {(props) => (
                  <div className="relative">
                    <input
                      {...props}
                      maxLength={160}
                      value={draft.summary}
                      onChange={(e) => set("summary", e.target.value)}
                      className={inputClass(Boolean(shown.summary), "pr-16")}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs">
                      {counter(draft.summary, 160)}
                    </span>
                  </div>
                )}
              </Field>
              <Field label="Açıklama" optional hint="Paragrafları boş satırla ayır.">
                {(props) => (
                  <textarea
                    {...props}
                    rows={6}
                    maxLength={3000}
                    value={draft.description}
                    onChange={(e) => set("description", e.target.value)}
                    className={inputClass(false, "resize-y")}
                  />
                )}
              </Field>
              <AttributeFields
                category={draft.category}
                value={draft.attributes}
                onChange={(next) => set("attributes", next)}
                errors={attempted ? detailErrors : {}}
              />
            </div>
          </Panel>

          <Panel
            title="Teknik özellikler"
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => set("specs", [...draft.specs, { label: "", value: "" }])}
              >
                <Plus className="size-4" aria-hidden />
                Satır ekle
              </Button>
            }
          >
            <div role="group" aria-label="Teknik özellikler" className="flex flex-col gap-3 p-5">
              <p className="text-xs text-subtle">İlk üç satır ilan kartında da görünür. Boş satırlar kaydedilmez.</p>
              <ul className="flex flex-col gap-2">
                {draft.specs.map((spec, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2 border-b border-line pb-2 last:border-b-0 sm:items-center sm:border-b-0 sm:pb-0"
                  >
                    <span className="mt-2.5 w-5 shrink-0 text-right text-xs tabular-nums text-subtle sm:mt-0">
                      {index + 1}
                    </span>
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[2fr_3fr]">
                      <input
                        aria-label={`${index + 1}. özellik adı`}
                        placeholder="Örn. Bellek"
                        value={spec.label}
                        onChange={(e) => setSpec(index, { label: e.target.value })}
                        className={inputClass(false, "py-2 text-sm")}
                      />
                      <input
                        aria-label={`${index + 1}. özellik değeri`}
                        placeholder="Örn. 8 GB GDDR6"
                        value={spec.value}
                        onChange={(e) => setSpec(index, { value: e.target.value })}
                        className={inputClass(false, "py-2 text-sm")}
                      />
                    </div>
                    <div className="flex shrink-0 flex-col sm:flex-row">
                      <IconButton
                        label={`${index + 1}. satırı yukarı taşı`}
                        onClick={() => moveSpec(index, -1)}
                        disabled={index === 0}
                        className="size-9"
                      >
                        <ArrowUp className="size-4" aria-hidden />
                      </IconButton>
                      <IconButton
                        label={`${index + 1}. satırı aşağı taşı`}
                        onClick={() => moveSpec(index, 1)}
                        disabled={index === draft.specs.length - 1}
                        className="size-9"
                      >
                        <ArrowDown className="size-4" aria-hidden />
                      </IconButton>
                      <IconButton
                        label={`${index + 1}. satırı sil`}
                        onClick={() =>
                          set(
                            "specs",
                            draft.specs.filter((_, i) => i !== index),
                          )
                        }
                        className="size-9 text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconButton>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>

          <Panel title={`Fotoğraflar (${draft.photos.length})`}>
            <div className="p-5">
              <PhotoPicker
                photos={draft.photos}
                onChange={(photos) => set("photos", photos)}
                onRemove={(photo) => setRemoved((current) => [...current, photo])}
                altPrefix={draft.title || "İlan"}
                error={shown.photos}
              />
            </div>
          </Panel>

          <InspectionEditor
            report={draft.inspection}
            category={draft.category}
            checkedBy={currentAdmin()?.displayName ?? ""}
            onChange={(inspection) => set("inspection", inspection)}
            onRemovePhoto={(photo) => setRemoved((current) => [...current, photo])}
          />
        </div>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-20">
          <Panel title="Yayın">
            <fieldset className="p-5">
              <legend className="sr-only">Yayın durumu</legend>
              <div className="flex flex-col gap-1">
                {listingStatuses.map((status) => (
                  <label
                    key={status}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                      draft.status === status ? "bg-raised font-semibold" : "hover:bg-surface",
                    )}
                  >
                    <input
                      type="radio"
                      name="yayin"
                      value={status}
                      checked={draft.status === status}
                      onChange={() => set("status", status)}
                      className="size-4 accent-[var(--fg)]"
                    />
                    {listingStatusLabel[status]}
                  </label>
                ))}
              </div>
              <div className="mt-4 border-t border-line pt-4">
                <Checkbox checked={draft.featured} onChange={(checked) => set("featured", checked)}>
                  Ana sayfada öne çıkar
                </Checkbox>
              </div>
            </fieldset>
          </Panel>

          <Panel title="Kurozen garantisi">
            <fieldset className="p-5">
              <legend className="sr-only">Kurozen garantisi</legend>
              <div className="flex flex-col gap-1">
                {[
                  { days: DEFAULT_WARRANTY_DAYS, label: "1 ay garanti" },
                  { days: 0, label: "Garantisiz (olduğu gibi)" },
                  ...(draft.warrantyDays !== DEFAULT_WARRANTY_DAYS && draft.warrantyDays !== 0
                    ? [{ days: draft.warrantyDays, label: `${draft.warrantyDays} gün garanti` }]
                    : []),
                ].map((option) => (
                  <label
                    key={option.days}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                      draft.warrantyDays === option.days ? "bg-raised font-semibold" : "hover:bg-surface",
                    )}
                  >
                    <input
                      type="radio"
                      name="garanti"
                      checked={draft.warrantyDays === option.days}
                      onChange={() => set("warrantyDays", option.days)}
                      className="size-4 accent-[var(--fg)]"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Teslim gününden başlar. Garantisiz satışta kontrol raporundaki kusurlar açıkça yazılı olmalı.
              </p>
            </fieldset>
          </Panel>

          {(draft.title || draft.specs.length > 0) && (
            <PriceData text={`${draft.title} ${draft.specs.map((spec) => spec.value).join(" ")}`} listingId={listing?.id} />
          )}
          {serverMode && listing?.status === "satildi" && <SaleEditor listing={listing} />}
          {serverMode && listing && <DeviceEditor listingId={listing.id} />}
          {serverMode && listing && <CostEditor listing={listing} />}

          <Panel title="Yayına hazır mı?">
            <ul className="flex flex-col gap-2 p-5 text-sm">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5">
                  {item.done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden />
                  ) : (
                    <Circle
                      className={cn("size-4 shrink-0", item.optional ? "text-subtle" : "text-warn")}
                      aria-hidden
                    />
                  )}
                  <span className={item.done ? "text-muted" : "text-fg"}>{item.label}</span>
                  <span className="sr-only">{item.done ? "tamam" : "eksik"}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {listing && listing.status === "yayinda" && <RequestsPanel listing={listing} />}
          {listing && <StatsPanel listingId={listing.id} />}

          <Panel title="Kart önizlemesi">
            <div className="p-5">
              <div inert className="pointer-events-none select-none">
                <ListingCard listing={preview} />
              </div>
              <p className="mt-3 text-xs text-subtle">Sitedeki ilan kartı böyle görünür.</p>
            </div>
          </Panel>
        </aside>
      </div>

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur transition-transform duration-200 lg:left-64",
          !dirty && "sm:invisible sm:translate-y-full",
        )}
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <p className="flex items-center gap-2 text-sm" role="status">
            {dirty ? (
              <>
                <span aria-hidden className="size-2 rounded-full bg-warn" />
                <span className="font-medium">Kaydedilmemiş değişiklikler var.</span>
              </>
            ) : (
              <span className="text-muted">Tüm değişiklikler kaydedildi.</span>
            )}
            <span className="hidden items-center gap-1 text-xs text-subtle md:flex" aria-hidden>
              <Kbd>⌘</Kbd>
              <Kbd>S</Kbd>
            </span>
          </p>
          <div className="flex gap-2">
            {dirty && listing && (
              <Button
                variant="ghost"
                onClick={() => {
                  setDraft(toDraft(listing));
                  setDirty(false);
                  setAttempted(false);
                }}
              >
                Geri al
              </Button>
            )}
            <Button type="submit" disabled={saving}>{saving ? "Kaydediliyor…" : "Kaydet"}</Button>
          </div>
        </div>
      </div>
    </form>
  );
};

export const AdminListingEditor = () => {
  const db = useDb();
  const id = useSearchParams().get("id");
  if (!db) return <LoadingBlock label="İlan yükleniyor" />;
  if (!id) return <Editor key="yeni" />;
  const listing = db.listings.find((item) => item.id === id);
  if (!listing) {
    return (
      <>
        <AdminPageHeader title="İlan" />
        <EmptyState
          icon={FileX}
          title="İlan bulunamadı"
          action={<ButtonLink href="/yonetim/ilanlar/">İlanlara dön</ButtonLink>}
        >
          İlan silinmiş olabilir.
        </EmptyState>
      </>
    );
  }
  return <Editor key={listing.id} listing={listing} />;
};
