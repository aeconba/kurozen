"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Eye, FileX, Plus, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { newId, saveListing } from "@/lib/domain";
import { categories, categoryLabel, conditionLabel, conditions, listingStatusLabel, listingStatuses } from "@/lib/labels";
import { removePhotos } from "@/lib/photos";
import type { Listing, ListingCategory, ListingCondition, ListingSpec, ListingStatus, Photo } from "@/lib/types";
import { parsePrice, validateListingDraft } from "@/lib/validation";
import { ShareDialog } from "../listings/share-dialog";
import { PhotoPicker } from "../offers/photo-picker";
import { SampleBadge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Checkbox, Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { withBase } from "@/lib/base-path";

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
});

const Editor = ({ listing }: { listing?: Listing }) => {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(listing));
  const [shareOpen, setShareOpen] = useState(false);
  const [removed, setRemoved] = useState<Photo[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  const errors = validateListingDraft({ ...draft, photoCount: draft.photos.length });
  const shown = attempted ? errors : {};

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    const id = listing?.id ?? newId("ilan");
    try {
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
              specs: draft.specs.filter((spec) => spec.label.trim() && spec.value.trim()).map((spec) => ({ label: spec.label.trim(), value: spec.value.trim() })),
              photos: draft.photos,
              status: draft.status,
              featured: draft.featured,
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
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-8">
      <div>
        <Link href="/yonetim/ilanlar/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          İlanlar
        </Link>
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="flex items-center gap-3 font-display text-2xl font-bold sm:text-3xl">
              {listing ? "İlanı düzenle" : "Yeni ilan"}
              {listing?.isSample && <SampleBadge />}
            </h1>
            {dirty && <p className="mt-1.5 text-sm text-warn">Kaydedilmemiş değişiklikler var.</p>}
          </div>
          <div className="flex gap-2">
            {listing && (
              <a
                href={withBase(`/ilan/?id=${listing.id}`)}
                target="_blank"
                rel="noopener"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong px-5 font-display text-sm font-semibold hover:border-fg hover:bg-raised"
              >
                <Eye className="size-4" aria-hidden />
                Sitede önizle
                <span className="sr-only">(yeni sekme)</span>
              </a>
            )}
            {listing && (
              <IconButton label="Paylaş ve Instagram görseli hazırla" onClick={() => setShareOpen(true)} className="size-11 border border-line-strong">
                <Share2 className="size-4" aria-hidden />
              </IconButton>
            )}
            <Button type="submit">Kaydet</Button>
          </div>
        </div>
        {listing && <ShareDialog listing={listing} open={shareOpen} onClose={() => setShareOpen(false)} />}
      </div>

      {saveError && (
        <Notice tone="danger" live>
          {saveError}
        </Notice>
      )}
      {attempted && Object.keys(errors).length > 0 && (
        <Notice tone="danger" title="Kaydetmeden önce düzelt" live>
          {Object.values(errors).join(" ")}
        </Notice>
      )}

      <div className="grid gap-8 xl:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <Field label="Başlık" error={shown.title}>
            {(props) => <input {...props} maxLength={120} value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass(Boolean(shown.title))} />}
          </Field>
          <div className="grid gap-6 sm:grid-cols-3">
            <Field label="Kategori">
              {(props) => (
                <select {...props} value={draft.category} onChange={(e) => set("category", e.target.value as ListingCategory)} className={inputClass(false, "h-11 py-0")}>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabel[category]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Kondisyon">
              {(props) => (
                <select {...props} value={draft.condition} onChange={(e) => set("condition", e.target.value as ListingCondition)} className={inputClass(false, "h-11 py-0")}>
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
                    if (value) setDraft((current) => ({ ...current, price: value.toLocaleString("tr-TR") }));
                  }}
                  className={inputClass(Boolean(shown.price), "tabular-nums")}
                />
              )}
            </Field>
          </div>
          <Field label="Kısa özet" hint="İlan kartında görünür, tek cümle." error={shown.summary}>
            {(props) => <input {...props} maxLength={160} value={draft.summary} onChange={(e) => set("summary", e.target.value)} className={inputClass(Boolean(shown.summary))} />}
          </Field>
          <Field label="Açıklama" optional hint="Paragrafları boş satırla ayır.">
            {(props) => (
              <textarea {...props} rows={6} maxLength={3000} value={draft.description} onChange={(e) => set("description", e.target.value)} className={inputClass(false, "resize-y")} />
            )}
          </Field>

          <div role="group" aria-labelledby="ozellik-baslik" className="flex flex-col gap-3">
            <div className="flex items-end justify-between">
              <h2 id="ozellik-baslik" className="text-sm font-medium">
                Teknik özellikler
              </h2>
              <Button variant="ghost" size="sm" onClick={() => set("specs", [...draft.specs, { label: "", value: "" }])}>
                <Plus className="size-4" aria-hidden />
                Satır ekle
              </Button>
            </div>
            <p className="text-xs text-subtle">İlk üç satır ilan kartında da görünür. Boş satırlar kaydedilmez.</p>
            <ul className="flex flex-col gap-2">
              {draft.specs.map((spec, index) => (
                <li key={index} className="flex items-start gap-2 border-b border-line pb-2 last:border-b-0 sm:items-center sm:border-b-0 sm:pb-0">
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
                  <IconButton label={`${index + 1}. satırı yukarı taşı`} onClick={() => moveSpec(index, -1)} disabled={index === 0} className="size-9">
                    <ArrowUp className="size-4" aria-hidden />
                  </IconButton>
                  <IconButton label={`${index + 1}. satırı aşağı taşı`} onClick={() => moveSpec(index, 1)} disabled={index === draft.specs.length - 1} className="size-9">
                    <ArrowDown className="size-4" aria-hidden />
                  </IconButton>
                  <IconButton label={`${index + 1}. satırı sil`} onClick={() => set("specs", draft.specs.filter((_, i) => i !== index))} className="size-9 text-danger">
                    <Trash2 className="size-4" aria-hidden />
                  </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <PhotoPicker
            photos={draft.photos}
            onChange={(photos) => set("photos", photos)}
            onRemove={(photo) => setRemoved((current) => [...current, photo])}
            altPrefix={draft.title || "İlan"}
            error={shown.photos}
          />
        </div>

        <aside className="flex flex-col gap-6">
          <fieldset className="rounded-xl border border-line p-5">
            <legend className="px-1 font-display text-sm font-bold">Yayın durumu</legend>
            <div className="mt-2 flex flex-col gap-1">
              {listingStatuses.map((status) => (
                <label
                  key={status}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                    draft.status === status ? "bg-raised font-semibold" : "hover:bg-surface",
                  )}
                >
                  <input type="radio" name="yayin" value={status} checked={draft.status === status} onChange={() => set("status", status)} className="size-4 accent-[var(--fg)]" />
                  {listingStatusLabel[status]}
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-subtle">
              Ziyaretçiler yalnızca &ldquo;Yayında&rdquo; ve &ldquo;Satıldı&rdquo; ilanları görür.
            </p>
          </fieldset>
          <div className="rounded-xl border border-line p-5">
            <Checkbox checked={draft.featured} onChange={(checked) => set("featured", checked)}>
              Ana sayfada öne çıkar
            </Checkbox>
          </div>
          <Button type="submit" size="lg">
            Kaydet
          </Button>
        </aside>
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
      <EmptyState icon={FileX} title="İlan bulunamadı" action={<ButtonLink href="/yonetim/ilanlar/">İlanlara dön</ButtonLink>}>
        İlan silinmiş olabilir.
      </EmptyState>
    );
  }
  return <Editor key={listing.id} listing={listing} />;
};
