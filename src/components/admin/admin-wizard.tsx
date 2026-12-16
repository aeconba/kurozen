"use client";

import { ImagePlus, Pencil, Plus, ServerOff, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { builtInParts, cpus, gpus, SLOTS, slotLabels, type Slot } from "@/lib/pc-catalog";
import { games, mergeCatalog, type ServerPart } from "@/lib/pc-wizard";
import { uploadPublicPhoto } from "@/lib/photos";
import { PhotoView } from "../photo";
import { Badge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Checkbox, Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { partSpecs } from "../wizard/wizard-data";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs } from "./admin-ui";

type Tab = "parcalar" | "oyunlar";
type Value = string | string[] | boolean;
type FieldDef = { key: string; label: string; kind: "text" | "int" | "decimal" | "select" | "multi" | "bool"; options?: string[]; hint?: string; optional?: boolean };

const SOCKETS = ["AM4", "AM5", "LGA1200", "LGA1700", "LGA1851"];
const MEMORY = ["DDR4", "DDR5"];
const equivalents = (slot: "cpu" | "gpu") => (slot === "cpu" ? cpus : gpus).map((part) => part.id);
const equivalentName = new Map([...cpus, ...gpus].map((part) => [part.id, part.name]));

const FIELDS: Record<Slot, FieldDef[]> = {
  cpu: [
    { key: "socket", label: "Soket", kind: "select", options: SOCKETS },
    { key: "memory", label: "Desteklediği bellek", kind: "multi", options: MEMORY },
    { key: "cores", label: "Çekirdek", kind: "int" },
    { key: "threads", label: "İş parçacığı", kind: "int" },
    { key: "boostGhz", label: "Turbo hız (GHz)", kind: "decimal" },
    { key: "power", label: "En yüksek güç (W)", kind: "int" },
    { key: "igpu", label: "Dahili grafik adı", kind: "text", optional: true, hint: "Yoksa boş bırak (F serisi gibi)." },
    { key: "boxCooler", label: "Kutusundan soğutucuyla çıkar", kind: "bool" },
    { key: "equivalent", label: "Performansça benzer model", kind: "select", options: equivalents("cpu"), hint: "Skor ve FPS tahmini bu modelden alınır." },
  ],
  gpu: [
    { key: "vram", label: "Video belleği (GB)", kind: "int" },
    { key: "power", label: "Kart gücü (W)", kind: "int" },
    { key: "equivalent", label: "Performansça benzer model", kind: "select", options: equivalents("gpu"), hint: "Skor ve FPS tahmini bu modelden alınır." },
  ],
  board: [
    { key: "socket", label: "Soket", kind: "select", options: SOCKETS },
    { key: "chipset", label: "Yonga seti", kind: "text", hint: "Örneğin B650" },
    { key: "form", label: "Boyut", kind: "select", options: ["E-ATX", "ATX", "Micro-ATX", "Mini-ITX"] },
    { key: "memory", label: "Bellek türü", kind: "select", options: MEMORY },
  ],
  ram: [
    { key: "memory", label: "Bellek türü", kind: "select", options: MEMORY },
    { key: "capacity", label: "Toplam kapasite (GB)", kind: "int" },
    { key: "sticks", label: "Modül sayısı", kind: "int" },
    { key: "speed", label: "Hız (MHz)", kind: "int" },
  ],
  storage: [
    { key: "kind", label: "Tür", kind: "select", options: ["NVMe Gen5", "NVMe Gen4", "NVMe Gen3", "SATA SSD", "HDD"] },
    { key: "capacity", label: "Kapasite (GB)", kind: "int" },
  ],
  psu: [
    { key: "watt", label: "Güç (W)", kind: "int" },
    { key: "rating", label: "Verim", kind: "select", options: ["80+ Standart", "80+ Bronze", "80+ Gold", "80+ Platinum"] },
    { key: "modular", label: "Kablo yapısı", kind: "select", options: ["Tam modüler", "Yarı modüler", "Modüler değil"] },
  ],
  case: [{ key: "form", label: "Boyut", kind: "select", options: ["Full Tower", "Mid Tower", "Mini Tower (mATX)", "Mini-ITX"] }],
  cooler: [
    { key: "kind", label: "Tür", kind: "select", options: ["Hava", "Sıvı (AIO)"] },
    { key: "sockets", label: "Desteklediği soketler", kind: "multi", options: SOCKETS },
  ],
};

const emptyValues = (slot: Slot): Record<string, Value> =>
  Object.fromEntries(FIELDS[slot].map((field) => [field.key, field.kind === "multi" ? [] : field.kind === "bool" ? false : field.kind === "select" && field.key !== "equivalent" ? (field.options?.[0] ?? "") : ""]));

const fromPart = (part: ServerPart): Record<string, Value> =>
  Object.fromEntries(
    FIELDS[part.slot].map((field) => {
      const value = part[field.key];
      if (field.kind === "multi") return [field.key, Array.isArray(value) ? value.map(String) : []];
      if (field.kind === "bool") return [field.key, value === true];
      return [field.key, value === null || value === undefined ? "" : String(value)];
    }),
  );

type Draft = { id?: string; slot: Slot; name: string; brand: string; values: Record<string, Value> };

const PartForm = ({ draft, onClose, onSaved }: { draft: Draft | null; onClose: () => void; onSaved: () => void }) => {
  const toast = useToast();
  const [current, setCurrent] = useState<Draft | null>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setCurrent(draft);
    setError(null);
  }, [draft]);
  if (!current) return null;

  const setValue = (key: string, value: Value) => setCurrent({ ...current, values: { ...current.values, [key]: value } });
  const save = async () => {
    const part: Record<string, unknown> = { id: current.id, slot: current.slot, name: current.name.trim(), brand: current.brand.trim() };
    for (const field of FIELDS[current.slot]) {
      const value = current.values[field.key];
      if (field.kind === "int") part[field.key] = value === "" ? null : Number.parseInt(String(value), 10);
      else if (field.kind === "decimal") part[field.key] = value === "" ? null : Number.parseFloat(String(value).replace(",", "."));
      else if (field.kind === "text" && field.optional) part[field.key] = String(value).trim() === "" ? null : String(value).trim();
      else part[field.key] = value;
    }
    setBusy(true);
    setError(null);
    try {
      await apiPost("admin/pc-part", { part });
      toast(current.id ? "Parça güncellendi" : "Parça eklendi");
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={current.id ? "Parçayı Düzenle" : "Parça Ekle"}
      description="Eklediğin parça sihirbazda katalogla birlikte, 'Mağazadan' etiketiyle görünür."
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Parça türü">
          {(props) => (
            <select
              {...props}
              value={current.slot}
              disabled={current.id !== undefined}
              onChange={(event) => {
                const slot = event.target.value as Slot;
                setCurrent({ ...current, slot, values: emptyValues(slot) });
              }}
              className={inputClass(false)}
            >
              {SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slotLabels[slot]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Marka" optional>
          {(props) => <input {...props} maxLength={40} value={current.brand} onChange={(event) => setCurrent({ ...current, brand: event.target.value })} className={inputClass(false)} />}
        </Field>
        <Field label="Model adı" className="sm:col-span-2">
          {(props) => <input {...props} maxLength={120} value={current.name} onChange={(event) => setCurrent({ ...current, name: event.target.value })} className={inputClass(false)} />}
        </Field>
        {FIELDS[current.slot].map((field) => {
          const value = current.values[field.key];
          if (field.kind === "bool")
            return (
              <div key={field.key} className="sm:col-span-2">
                <Checkbox checked={value === true} onChange={(checked) => setValue(field.key, checked)}>
                  {field.label}
                </Checkbox>
              </div>
            );
          if (field.kind === "multi") {
            const list = Array.isArray(value) ? value : [];
            return (
              <fieldset key={field.key} className="sm:col-span-2">
                <legend className="text-sm font-medium">{field.label}</legend>
                <div className="mt-2 flex flex-wrap gap-4">
                  {field.options?.map((option) => (
                    <Checkbox key={option} checked={list.includes(option)} onChange={(checked) => setValue(field.key, checked ? [...list, option] : list.filter((item) => item !== option))}>
                      {option}
                    </Checkbox>
                  ))}
                </div>
              </fieldset>
            );
          }
          return (
            <Field key={field.key} label={field.label} hint={field.hint} optional={field.optional} className={field.key === "equivalent" ? "sm:col-span-2" : undefined}>
              {(props) =>
                field.kind === "select" ? (
                  <select {...props} value={String(value)} onChange={(event) => setValue(field.key, event.target.value)} className={inputClass(false)}>
                    {field.key === "equivalent" && <option value="">Seç</option>}
                    {field.options?.map((option) => (
                      <option key={option} value={option}>
                        {equivalentName.get(option) ?? option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...props}
                    inputMode={field.kind === "int" ? "numeric" : field.kind === "decimal" ? "decimal" : undefined}
                    value={String(value)}
                    onChange={(event) => setValue(field.key, event.target.value)}
                    className={inputClass(false)}
                  />
                )
              }
            </Field>
          );
        })}
      </div>
      {error && (
        <div className="mt-4">
          <Notice tone="danger" live>
            {error}
          </Notice>
        </div>
      )}
    </Dialog>
  );
};

const GameImages = ({ images, onChange }: { images: Record<string, string>; onChange: (images: Record<string, string>) => void }) => {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const set = async (game: string, file: File | null) => {
    setBusy(game);
    try {
      const photoId = file ? (await uploadPublicPhoto(file, game)).id : null;
      const result = await apiPost<{ games: Record<string, string> }>("admin/game-image", { game, photoId });
      onChange(result.games);
      toast(file ? "Görsel kaydedildi" : "Görsel kaldırıldı");
    } catch (caught) {
      toast(errorText(caught), "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Notice tone="info">
        Görsel yüklemezsen oyun, adının kısaltmasıyla sade bir kartta görünür. Yalnızca kullanma hakkın olan görseller yükle (örneğin kendi ekran
        görüntün); oyun logoları ve kapakları sahiplerinin markasıdır.
      </Notice>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => {
          const image = images[game.key];
          return (
            <li key={game.key} className="overflow-hidden rounded-xl border border-line" data-game={game.key}>
              <div className="aspect-[16/7] bg-inverse">
                {image ? (
                  <PhotoView photo={{ kind: "server", id: image, alt: game.name }} alt={game.name} sizes="aspect-[16/7]" className="h-full" imgClassName="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center px-4 font-display text-3xl font-black text-inverse-fg">{game.mark}</div>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <p className="min-w-0 truncate text-sm font-semibold">{game.name}</p>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="secondary" disabled={busy === game.key} onClick={() => inputs.current[game.key]?.click()}>
                    <ImagePlus className="size-4" aria-hidden />
                    {image ? "Değiştir" : "Görsel Yükle"}
                  </Button>
                  {image && (
                    <IconButton label={`${game.name} görselini kaldır`} disabled={busy === game.key} onClick={() => void set(game.key, null)} className="size-9 text-danger">
                      <Trash2 className="size-4" aria-hidden />
                    </IconButton>
                  )}
                </div>
                <input
                  ref={(element) => {
                    inputs.current[game.key] = element;
                  }}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label={`${game.name} görseli seç`}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    if (file) void set(game.key, file);
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
};

/** Yönetim → PC Sihirbazı: parts the shop adds to the built-in catalog, and pictures for the FPS cards. */
export const AdminWizard = () => {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("parcalar");
  const [data, setData] = useState<{ parts: ServerPart[]; games: Record<string, string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<ServerPart | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!serverMode) return;
    apiGet<{ parts: ServerPart[]; games: Record<string, string> }>("wizard/catalog")
      .then(setData)
      .catch((caught) => setError(errorText(caught)));
  }, [round]);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="PC Sihirbazı" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Parça ve oyun görseli ekleme canlı sitede çalışır.
        </EmptyState>
      </>
    );
  }

  const remove = async () => {
    if (!toDelete) return;
    try {
      await apiPost("admin/pc-part-delete", { id: toDelete.id });
      toast("Parça silindi");
      setRound((value) => value + 1);
    } catch (caught) {
      toast(errorText(caught), "danger");
    } finally {
      setToDelete(null);
    }
  };

  const merged = new Map((data ? mergeCatalog([], data.parts) : []).map((part) => [part.id, part]));

  return (
    <>
      <AdminPageHeader
        title="PC Sihirbazı"
        description="Sitedeki PC Toplama Sihirbazı'nın hazır kataloğuna kendi parçalarını ekle, FPS kartlarına görsel koy."
        actions={
          <>
            <ButtonLink href="/pc-toplama/" variant="secondary" target="_blank">
              Sihirbazı Aç
            </ButtonLink>
            {tab === "parcalar" && (
              <Button onClick={() => setDraft({ slot: "gpu", name: "", brand: "", values: emptyValues("gpu") })}>
                <Plus className="size-4" aria-hidden />
                Parça Ekle
              </Button>
            )}
          </>
        }
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="mb-5">
        <FilterTabs
          label="Sihirbaz bölümü"
          value={tab}
          onChange={setTab}
          options={[
            { value: "parcalar", label: "Eklenen Parçalar", count: data?.parts.length },
            { value: "oyunlar", label: "Oyun Görselleri" },
          ]}
        />
      </div>
      {!data ? (
        <LoadingBlock label="Yükleniyor" />
      ) : tab === "oyunlar" ? (
        <GameImages images={data.games} onChange={(images) => setData({ ...data, games: images })} />
      ) : data.parts.length === 0 ? (
        <EmptyState icon={Plus} title="Henüz parça eklemedin">
          Sihirbazın hazır kataloğunda {builtInParts.length} gerçek model var. Katalogda olmayan bir modeli (örneğin elindeki bir kartın üretici versiyonunu) buradan ekleyebilirsin.
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {data.parts.map((part) => {
            const view = merged.get(part.id);
            return (
              <li key={part.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {part.name}
                    <Badge tone="outline">{slotLabels[part.slot]}</Badge>
                  </p>
                  {view && <p className="text-xs text-muted">{partSpecs(view).join(" · ")}</p>}
                  {part.equivalent && <p className="text-xs text-subtle">Benzer model: {equivalentName.get(part.equivalent) ?? "katalogda yok, tahmin gösterilmez"}</p>}
                </div>
                <IconButton label={`${part.name} düzenle`} onClick={() => setDraft({ id: part.id, slot: part.slot, name: part.name, brand: part.brand, values: fromPart(part) })}>
                  <Pencil className="size-4" aria-hidden />
                </IconButton>
                <IconButton label={`${part.name} sil`} onClick={() => setToDelete(part)} className="text-danger">
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}

      <PartForm draft={draft} onClose={() => setDraft(null)} onSaved={() => setRound((value) => value + 1)} />

      <Dialog open={toDelete !== null} onClose={() => setToDelete(null)} title="Parçayı Sil" size="sm">
        <p className="text-sm text-muted">{toDelete?.name} sihirbazdan kaldırılacak. Bu parçayı kaydetmiş müşterilerin sistemlerinde o parça boş görünür.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={() => void remove()}>
            Sil
          </Button>
        </div>
      </Dialog>
    </>
  );
};
