"use client";

import { AlertTriangle, ArrowRight, Gauge, Link2, Repeat, Send, Wrench, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useDb } from "@/lib/client-store";
import { formatPrice } from "@/lib/labels";
import { SLOTS, slotLabels, type PcPart, type Slot } from "@/lib/pc-catalog";
import { games, presetLabels, resolutions, resolveSelection, selectionToQuery, type Preset, type Selection } from "@/lib/pc-wizard";
import { analyzeUpgrade, stockFor, tierLabel, upgradeFromParams, upgradeQuery, type Upgrade, type UpgradeKind, type UpgradeTarget } from "@/lib/upgrade";
import { BuildRequestForm } from "../builds/build-request-form";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Segmented } from "../ui/segmented";
import { LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";
import { PartPicker } from "../wizard/part-picker";
import { partSpecs, slotIcons, useWizardCatalog } from "../wizard/wizard-data";

const PRESETS: Preset[] = ["orta", "yuksek", "ultra"];
const MAX_GAMES = 6;
const MAX_SUGGESTIONS = 6;

const kindTitle: Record<UpgradeKind, string> = {
  gpu: "Ekran kartı",
  cpu: "İşlemci",
  platform: "Yeni platform",
  ram: "Bellek",
  storage: "Depolama",
};

const limitText = { gpu: "Ekran kartı", cpu: "İşlemci", cap: "Oyunun sınırı" } as const;

const bottleneckText = {
  gpu: "Seçtiğin oyunların çoğunda ekran kartı sınırlıyor; en büyük farkı kart değişimi yaratır.",
  cpu: "Seçtiğin oyunların çoğunda işlemci sınırlıyor; daha güçlü kart takarsan farkı tam göremezsin.",
  denge: "İşlemci ve ekran kartı bu hedefte dengeli; aşağıdaki öneriler hangisinin ne kadar fark yarattığını gösteriyor.",
};

/** "Ekran kartını değiştir: RTX 4060" style line for the request note. */
const requestNote = (upgrade: Upgrade, target: UpgradeTarget) => {
  const parts = upgrade.parts.map((part) => part.name).join(" + ");
  const was = upgrade.replaces.length ? ` (şu an: ${upgrade.replaces.join(" + ")})` : "";
  const gain = upgrade.gain !== null ? `, tahmini +%${upgrade.gain} FPS` : "";
  return `Sistemini Yükselt: ${kindTitle[upgrade.kind]} → ${parts}${was}. Hedef ${target.resolution} ${presetLabels[target.preset].toLocaleLowerCase("tr")} ayar${gain}.`;
};

/** Sistemini Yükselt: the parts you have now, the games you play; which change helps most, with stock when we have it. */
export const UpgradeAdvisor = () => {
  const catalog = useWizardCatalog();
  const db = useDb();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { selection, target } = useMemo(() => upgradeFromParams(params, catalog.parts), [params, catalog.parts]);
  const build = useMemo(() => resolveSelection(selection, catalog.parts), [selection, catalog.parts]);
  const chosenGames = useMemo(() => games.filter((game) => target.games.includes(game.key)), [target.games]);
  const result = useMemo(
    () => analyzeUpgrade({ build, resolution: target.resolution, preset: target.preset, games: chosenGames, catalog: catalog.parts }),
    [build, target.resolution, target.preset, chosenGames, catalog.parts],
  );
  const [picking, setPicking] = useState<Slot | null>(null);
  const [asking, setAsking] = useState<Upgrade | null>(null);

  const go = (next: Selection, nextTarget: UpgradeTarget = target) => router.replace(`${pathname}?${upgradeQuery(next, nextTarget)}`, { scroll: false });
  const pick = (part: PcPart) => go({ ...selection, [part.slot]: part.id });
  const remove = (slot: Slot) => {
    const { [slot]: _gone, ...rest } = selection;
    go(rest);
  };
  const toggleGame = (key: string) => {
    const has = target.games.includes(key);
    if (has && target.games.length === 1) return;
    if (!has && target.games.length >= MAX_GAMES) {
      toast(`En fazla ${MAX_GAMES} oyun seçebilirsin.`, "danger");
      return;
    }
    go(selection, { ...target, games: has ? target.games.filter((item) => item !== key) : [...target.games, key] });
  };

  const listings = db?.listings ?? [];
  const suggestions = (result?.upgrades ?? []).slice(0, MAX_SUGGESTIONS);
  const chosen = SLOTS.filter((slot) => build[slot]).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Bağlantı kopyalandı");
    } catch {
      toast("Kopyalanamadı; adres çubuğundaki bağlantıyı paylaşabilirsin.", "danger");
    }
  };

  return (
    <div className="flex flex-col gap-14 pt-10 pb-16">
      <section aria-labelledby="sistem-baslik">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="sistem-baslik" className="font-display text-2xl font-bold tracking-tight">
              Şu Anki Sistemin
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">En az işlemci ve ekran kartı (ya da dahili grafikli işlemci) gerekli. Ne kadar çok parça seçersen öneri o kadar isabetli olur.</p>
          </div>
          {chosen > 0 && (
            <Button variant="ghost" size="sm" onClick={copy}>
              <Link2 className="size-4" aria-hidden />
              Bağlantıyı Kopyala
            </Button>
          )}
        </div>
        <ul className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
          {SLOTS.map((slot) => {
            const part = build[slot];
            const Icon = slotIcons[slot];
            return (
              <li key={slot} data-slot={slot} className="flex items-center gap-3 bg-canvas px-4 py-3.5">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg border", part ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted")}>
                  <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{slotLabels[slot]}</p>
                  {part ? (
                    <p className="truncate text-sm font-semibold" title={partSpecs(part).join(" · ")}>
                      {part.name}
                    </p>
                  ) : (
                    <p className="text-sm text-subtle">Seçilmedi</p>
                  )}
                </div>
                <Button variant={part ? "secondary" : "primary"} size="sm" onClick={() => setPicking(slot)} aria-label={`${slotLabels[slot]} ${part ? "değiştir" : "seç"}`}>
                  {part ? "Değiştir" : "Seç"}
                </Button>
                {part && (
                  <IconButton label={`${slotLabels[slot]} kaldır`} onClick={() => remove(slot)} className="size-8">
                    <X className="size-4" aria-hidden />
                  </IconButton>
                )}
              </li>
            );
          })}
        </ul>
        {!catalog.ready && <p className="mt-2 text-xs text-subtle">Mağazanın eklediği parçalar yükleniyor…</p>}
      </section>

      <section aria-labelledby="hedef-baslik">
        <h2 id="hedef-baslik" className="font-display text-2xl font-bold tracking-tight">
          Hedefin
        </h2>
        <p className="mt-1 text-sm text-muted">Hangi çözünürlükte, hangi ayarda, hangi oyunları oynuyorsun? Öneriler buna göre sıralanır.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Segmented label="Çözünürlük" options={resolutions} value={target.resolution} onChange={(resolution) => go(selection, { ...target, resolution })} text={(item) => item} />
          <Segmented label="Grafik ayarı" options={PRESETS} value={target.preset} onChange={(preset) => go(selection, { ...target, preset })} text={(item) => presetLabels[item]} />
        </div>
        <div role="group" aria-label="Oyunlar" className="mt-4 flex flex-wrap gap-2">
          {games.map((game) => {
            const on = target.games.includes(game.key);
            return (
              <button
                key={game.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleGame(game.key)}
                className={cn(
                  "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  on ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {game.name}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-subtle">
          {target.games.length}/{MAX_GAMES} oyun seçili.
        </p>
      </section>

      <section aria-labelledby="durum-baslik">
        <h2 id="durum-baslik" className="font-display text-2xl font-bold tracking-tight">
          Şu Anki Performans
        </h2>
        {!result ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted sm:p-5">
            <Gauge className="size-5 shrink-0" aria-hidden />
            Önce işlemcini ve ekran kartını seç; dahili grafikli bir işlemcin varsa kart olmadan da hesaplarız.
          </div>
        ) : (
          <>
            <p className="mt-2 max-w-3xl text-sm text-muted" data-testid="darbogaz">
              {bottleneckText[result.bottleneck]}
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-line">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Seçtiğin oyunlarda {target.resolution} {presetLabels[target.preset]} ayarda tahmini FPS
                </caption>
                <thead className="bg-raised text-left text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      Oyun
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      Tahmini FPS
                    </th>
                    <th scope="col" className="hidden px-4 py-2.5 font-semibold sm:table-cell">
                      Sınırlayan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {result.current.map((row) => (
                    <tr key={row.game.key} data-game={row.game.key}>
                      <th scope="row" className="px-4 py-2.5 text-left font-medium">
                        {row.game.name}
                        {row.limit && <span className="block text-xs font-normal text-muted sm:hidden">{limitText[row.limit]} sınırlıyor</span>}
                      </th>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{row.fps ? `~${row.fps}` : "—"}</td>
                      <td className="hidden px-4 py-2.5 text-muted sm:table-cell">{row.limit ? limitText[row.limit] : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {result && (
        <section aria-labelledby="oneri-baslik">
          <h2 id="oneri-baslik" className="font-display text-2xl font-bold tracking-tight">
            Önerilen Yükseltmeler
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Her öneri tek bir değişiklik; geri kalan parçaların aynı kalır. Ekonomik, dengeli ve sınır basamaklarında o farkı yaratan en makul parçayı
            seçtik, en pahalısını değil; sınırın ötesinde diğer parçan frenler, fark artmaz.
          </p>
          {suggestions.length === 0 ? (
            <Notice tone="ok" className="mt-5">
              Bu hedef için sistemin zaten dengeli görünüyor; katalogdaki parçalarla belirgin bir fark yaratacak tek bir değişiklik bulamadık. Daha yüksek
              çözünürlük ya da ayar seçerek tekrar bakabilirsin.
            </Notice>
          ) : (
            <ol className="mt-5 grid gap-4 lg:grid-cols-2">
              {suggestions.map((upgrade, index) => (
                <UpgradeCard
                  key={upgrade.key}
                  upgrade={upgrade}
                  best={index === 0 && upgrade.gain !== null}
                  stock={stockFor(upgrade.parts[0]!, listings, catalog.parts).slice(0, 2)}
                  wizardHref={`/pc-toplama/?${selectionToQuery(upgrade.selection)}`}
                  onAsk={() => setAsking(upgrade)}
                />
              ))}
            </ol>
          )}
          <p className="mt-4 text-xs leading-relaxed text-subtle">
            FPS değerleri PC Sihirbazı&apos;nın tahminidir, garanti değildir; sürücü, oyun güncellemesi, DLSS / FSR ve sıcaklık sonucu değiştirir. Parçaları
            takmadan önce anakartının ve kasanın uyumunu birlikte kontrol edelim.
          </p>
        </section>
      )}

      <PartPicker slot={picking} parts={catalog.parts} build={build} selectedId={picking ? selection[picking] : undefined} onPick={pick} onClose={() => setPicking(null)} />

      <Dialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        title="Bu Yükseltmeyi Talep Et"
        description="Şu anki parçaların ve istediğin yükseltme bize ulaşır; eldeki ikinci el parçalarla ya da takasla teklif hazırlarız."
        size="lg"
      >
        {asking && (
          <BuildRequestForm
            key={asking.key}
            parts={SLOTS.flatMap((slot) => (build[slot] ? [{ slot, name: build[slot]!.name }] : []))}
            wizard={selectionToQuery(asking.selection)}
            note={requestNote(asking, target)}
          />
        )}
      </Dialog>
    </div>
  );
};

type CardProps = {
  upgrade: Upgrade;
  best: boolean;
  stock: { id: string; title: string; price: number }[];
  wizardHref: string;
  onAsk: () => void;
};

const UpgradeCard = ({ upgrade, best, stock, wizardHref, onAsk }: CardProps) => {
  const titleId = `oneri-${upgrade.key.replace(/[^a-z0-9]/gi, "-")}`;
  const takas = stock[0] ? `/teklif-olustur/?takas=${stock[0].id}` : "/takas/";
  return (
    <li aria-labelledby={titleId} data-upgrade={upgrade.kind} className={cn("flex flex-col rounded-2xl border p-5 sm:p-6", best ? "border-fg" : "border-line")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap">{kindTitle[upgrade.kind]}</span>
            {upgrade.tier && (
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] tracking-wider whitespace-nowrap", best ? "bg-inverse text-inverse-fg" : "border border-line text-muted")}>
                {tierLabel(upgrade.kind, upgrade.tier)}
              </span>
            )}
          </p>
          <h3 id={titleId} className="mt-2 font-display text-lg leading-snug font-bold">
            {upgrade.parts.map((part) => part.name).join(" + ")}
          </h3>
          {upgrade.replaces.length > 0 && <p className="mt-1 text-xs text-muted">Yerine: {upgrade.replaces.join(", ")}</p>}
        </div>
        <p className="shrink-0 text-right">
          {upgrade.gain !== null ? (
            <>
              <span className="block font-display text-2xl font-black tabular-nums sm:text-3xl" data-testid="kazanc">
                +%{upgrade.gain}
              </span>
              <span className="text-xs text-muted">ortalama FPS</span>
            </>
          ) : (
            <span className="block max-w-28 text-sm font-semibold">Daha hızlı açılış</span>
          )}
        </p>
      </div>

      {upgrade.gain !== null && (
        <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-sm">
          {upgrade.deltas.map((row) => (
            <li key={row.game.key} className="flex items-center justify-between gap-3">
              <span className="truncate text-muted">{row.game.name}</span>
              <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                <span className="text-muted">~{row.before ?? "—"}</span>
                <ArrowRight className="size-3.5 text-subtle" aria-label="yerine" />
                <span className="font-semibold">~{row.after ?? "—"} FPS</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {upgrade.notes.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {upgrade.notes.map((note) => (
            <li key={note} className="flex gap-2 text-xs leading-relaxed text-muted">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
              {note}
            </li>
          ))}
        </ul>
      )}

      {stock.length > 0 && (
        <div className="mt-4 rounded-xl bg-raised p-3">
          <p className="text-xs font-semibold text-ok">Stokta var</p>
          <ul className="mt-1 flex flex-col gap-1">
            {stock.map((listing) => (
              <li key={listing.id} className="flex items-baseline justify-between gap-3 text-sm">
                <Link href={`/ilan/?id=${listing.id}`} className="min-w-0 truncate font-semibold underline-offset-2 hover:underline">
                  {listing.title}
                </Link>
                <span className="shrink-0 font-semibold tabular-nums">{formatPrice(listing.price)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <Button size="sm" onClick={onAsk}>
          <Send className="size-4" aria-hidden />
          Bu Yükseltmeyi Talep Et
        </Button>
        <ButtonLink size="sm" variant="secondary" href={wizardHref}>
          <Wrench className="size-4" aria-hidden />
          Sihirbazda Aç
        </ButtonLink>
        <ButtonLink size="sm" variant="ghost" href={takas}>
          <Repeat className="size-4" aria-hidden />
          Takasla Yükselt
        </ButtonLink>
      </div>
    </li>
  );
};

export const UpgradeAdvisorFallback = () => <LoadingBlock label="Yükseltme önerileri yükleniyor" rows={6} />;
