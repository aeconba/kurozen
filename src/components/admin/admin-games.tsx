"use client";

import { ExternalLink, ImagePlus, ListChecks, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { apiPost, errorText } from "@/lib/api";
import { builtInCover } from "@/lib/game-covers";
import { checkedText, cleanRequirements, defaultRequirements, requirementsFor, SPEC_FIELDS, type GameRequirements, type SpecKey } from "@/lib/game-requirements";
import { games, type Game } from "@/lib/pc-wizard";
import { uploadPublicPhoto } from "@/lib/photos";
import { GameCoverImage } from "../wizard/game-cover";
import { Badge } from "../ui/badge";
import { Button, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";

type Tier = "min" | "rec";
type Draft = { tiers: Record<Tier, Record<SpecKey, string>>; note: string; label: string; url: string };

const TIER_LABEL: Record<Tier, string> = { min: "En düşük", rec: "Önerilen" };
const thisMonth = () => new Date().toISOString().slice(0, 7);

const toDraft = (entry: GameRequirements | null): Draft => {
  const tier = (spec?: Partial<Record<SpecKey, string>>) =>
    Object.fromEntries(SPEC_FIELDS.map(({ key }) => [key, spec?.[key] ?? ""])) as Record<SpecKey, string>;
  return { tiers: { min: tier(entry?.min), rec: tier(entry?.rec) }, note: entry?.note ?? "", label: entry?.source.label ?? "", url: entry?.source.url ?? "" };
};

const RequirementsForm = ({
  game,
  current,
  overridden,
  onClose,
  onSaved,
}: {
  game: Game | null;
  current: GameRequirements | null;
  overridden: boolean;
  onClose: () => void;
  onSaved: (all: Record<string, GameRequirements>) => void;
}) => {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(current));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (requirements: GameRequirements | null, message: string) => {
    if (!game) return;
    setBusy(true);
    try {
      const result = await apiPost<{ requirements: Record<string, GameRequirements> }>("admin/game-requirements", { game: game.key, requirements });
      onSaved(result.requirements);
      toast(message);
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    let cleaned: GameRequirements;
    try {
      cleaned = cleanRequirements({
        min: draft.tiers.min,
        rec: draft.tiers.rec,
        note: draft.note,
        source: { label: draft.label, url: draft.url },
        checked: thisMonth(),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Bilgiler geçersiz.");
      return;
    }
    void send(cleaned, "Gereksinimler kaydedildi");
  };

  return (
    <Dialog
      open={game !== null}
      onClose={onClose}
      title={game ? `${game.name} gereksinimleri` : ""}
      description="Yayıncının resmi sayfasındaki listeyi yaz. Boş bıraktığın alan sitede “Resmi sayfada” diye görünür."
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {overridden ? (
            <Button variant="ghost" disabled={busy} onClick={() => void send(null, "Hazır listeye dönüldü")}>
              <RotateCcw className="size-4" aria-hidden />
              Hazır Listeye Dön
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button disabled={busy} onClick={save}>
              Kaydet
            </Button>
          </div>
        </div>
      }
    >
      {error && (
        <Notice tone="danger" className="mb-4">
          {error}
        </Notice>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        {(["min", "rec"] as const).map((tier) => (
          <fieldset key={tier} className="flex flex-col gap-3">
            <legend className="mb-2 font-display text-sm font-bold">{TIER_LABEL[tier]}</legend>
            {SPEC_FIELDS.map(({ key, label }) => (
              <label key={key} className="flex flex-col gap-1.5 text-sm font-medium">
                {label}
                <input
                  aria-label={`${TIER_LABEL[tier]}: ${label}`}
                  className={inputClass()}
                  maxLength={200}
                  value={draft.tiers[tier][key]}
                  onChange={(event) => setDraft({ ...draft, tiers: { ...draft.tiers, [tier]: { ...draft.tiers[tier], [key]: event.target.value } } })}
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Field label="Kaynak adı" hint="Örnek: Steam mağaza sayfası">
          {(props) => <input {...props} className={inputClass()} maxLength={200} value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} />}
        </Field>
        <Field label="Kaynak adresi" hint="https:// ile başlayan resmi sayfa">
          {(props) => <input {...props} type="url" inputMode="url" className={inputClass()} maxLength={200} value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} />}
        </Field>
        <Field label="Not" optional hint="Örnek: Windows 11'de TPM 2.0 gerekir." className="sm:col-span-2">
          {(props) => <input {...props} className={inputClass()} maxLength={200} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />}
        </Field>
      </div>
      <p className="mt-4 text-xs text-subtle">Kaydedince “son kontrol” tarihi bu ay olur.</p>
    </Dialog>
  );
};

/** Yönetim → PC Sihirbazı → Oyunlar: each game's cover on the FPS cards and its requirement list. */
export const AdminGames = ({
  images,
  requirements,
  onImages,
  onRequirements,
}: {
  images: Record<string, string>;
  requirements: Record<string, GameRequirements>;
  onImages: (images: Record<string, string>) => void;
  onRequirements: (all: Record<string, GameRequirements>) => void;
}) => {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Game | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const setImage = async (game: string, file: File | null) => {
    setBusy(game);
    try {
      const photoId = file ? (await uploadPublicPhoto(file, game)).id : null;
      const result = await apiPost<{ games: Record<string, string> }>("admin/game-image", { game, photoId });
      onImages(result.games);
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
        Steam&apos;de satılan oyunlar yayıncının mağaza kapağıyla, Valorant ve League of Legends Riot&apos;un kendi görseliyle hazır gelir. Başka bir kapak istersen yatay bir görsel yükle (önerilen oran 616×353);
        yüklediğin görsel hazır kapağın yerine geçer, kaldırınca hazır kapak geri gelir. Fortnite ve Minecraft&apos;ın hazır
        kapağı yok; görsel yüklemezsen adının kısaltmasıyla sade bir kartta görünürler. Görseli yayıncının resmi basın sayfasından almanı öneririz.
      </Notice>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => {
          const image = images[game.key];
          const entry = requirementsFor(game.key, requirements);
          const overridden = Boolean(requirements[game.key]);
          return (
            <li key={game.key} className="flex flex-col overflow-hidden rounded-xl border border-line" data-game={game.key}>
              <div className="aspect-[616/353] overflow-hidden bg-inverse">
                <GameCoverImage game={game} uploads={images} alt={game.name} />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {game.name}
                    {!image && builtInCover(game.key) && <Badge tone="outline">Hazır kapak</Badge>}
                    {overridden && <Badge tone="outline">Panelden düzenlendi</Badge>}
                  </p>
                  {entry && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      {entry.min || entry.rec ? "Gereksinimler girili" : "Yalnızca kaynak bağlantısı"} · Son kontrol {checkedText(entry.checked)}
                      <a href={entry.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
                        Kaynak
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </p>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap gap-1">
                  <Button size="sm" variant="secondary" disabled={busy === game.key} onClick={() => inputs.current[game.key]?.click()}>
                    <ImagePlus className="size-4" aria-hidden />
                    {image ? "Kapağı Değiştir" : "Kapak Yükle"}
                  </Button>
                  <Button size="sm" variant="secondary" aria-label={`${game.name} gereksinimlerini düzenle`} onClick={() => setEditing(game)}>
                    <ListChecks className="size-4" aria-hidden />
                    Gereksinimler
                  </Button>
                  {image && (
                    <IconButton label={`${game.name} görselini kaldır`} disabled={busy === game.key} onClick={() => void setImage(game.key, null)} className="size-9 text-danger">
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
                  aria-label={`${game.name} kapak görseli seç`}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    if (file) void setImage(game.key, file);
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <RequirementsForm
        key={editing?.key ?? "kapali"}
        game={editing}
        current={editing ? requirementsFor(editing.key, requirements) : null}
        overridden={editing ? Boolean(requirements[editing.key]) : false}
        onClose={() => setEditing(null)}
        onSaved={onRequirements}
      />
      <p className="mt-4 text-xs text-subtle">Hazır listede {Object.keys(defaultRequirements).length} oyun var; düzenlediğin oyun sitede senin yazdığınla görünür.</p>
    </>
  );
};
