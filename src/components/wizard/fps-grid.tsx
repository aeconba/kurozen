"use client";

import { Gamepad2, ListChecks } from "lucide-react";
import { useState } from "react";
import { requirementsFor, type GameRequirements } from "@/lib/game-requirements";
import { estimateFps, games, presetLabels, resolutions, type Game, type Preset, type Resolution, type Resolved } from "@/lib/pc-wizard";
import { PhotoView } from "../photo";
import { Segmented } from "../ui/segmented";
import { GameRequirementsDialog } from "./game-requirements-dialog";

const verdict = (fps: number) => (fps >= 100 ? "Çok akıcı" : fps >= 60 ? "Akıcı" : fps >= 30 ? "Oynanabilir" : "Zorlanır");
const PRESETS: Preset[] = ["orta", "yuksek", "ultra"];

type Props = { build: Resolved; gameImages: Record<string, string>; requirements: Record<string, GameRequirements> };

/**
 * Estimated FPS per popular game. Each card shows the panel's uploaded cover, or a plain name card; never a picture
 * we fetched ourselves. A card opens the game's official minimum and recommended requirements.
 */
export const FpsGrid = ({ build, gameImages, requirements }: Props) => {
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const [preset, setPreset] = useState<Preset>("yuksek");
  const [open, setOpen] = useState<Game | null>(null);
  const ready = games.map((game) => ({ game, estimate: estimateFps(game, build, resolution, preset) }));
  const any = ready.some((item) => item.estimate !== null);

  return (
    <section aria-labelledby="fps-baslik" className="mt-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="fps-baslik" className="font-display text-2xl font-bold tracking-tight">
            Tahmini Oyun Performansı
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">Ortalama FPS tahminidir, garanti değildir. Nasıl hesaplandığı aşağıda yazıyor.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented label="Çözünürlük" options={resolutions} value={resolution} onChange={setResolution} text={(item) => item} />
          <Segmented label="Grafik ayarı" options={PRESETS} value={preset} onChange={setPreset} text={(item) => presetLabels[item]} />
        </div>
      </div>
      {!any && (
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted sm:p-5">
          <Gamepad2 className="size-5 shrink-0" aria-hidden />
          FPS tahmini için bir işlemci ve bir ekran kartı seç (dahili grafikli işlemcilerde ekran kartı olmadan da hesaplanır). Sistem gereksinimleri için oyuna dokun.
        </div>
      )}
      <ul className="mt-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {ready.map(({ game, estimate }) => {
          const image = gameImages[game.key];
          return (
            <li key={game.key} data-game={game.key}>
              <button
                type="button"
                onClick={() => setOpen(game)}
                className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-line text-left transition-colors hover:border-line-strong focus-visible:border-fg"
              >
                <span className="relative block aspect-[460/215] w-full overflow-hidden bg-inverse">
                  {image ? (
                    <PhotoView
                      photo={{ kind: "server", id: image, alt: "" }}
                      alt=""
                      sizes="(min-width: 1024px) 25vw, 50vw"
                      className="h-full"
                      imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                    />
                  ) : (
                    <span aria-hidden className="flex h-full items-center justify-between gap-2 px-3 text-inverse-fg sm:px-4">
                      <span className="font-display text-2xl font-black tracking-tight opacity-90 sm:text-3xl">{game.mark}</span>
                      <span className="hidden text-right text-[11px] font-medium tracking-wide uppercase opacity-60 sm:block">{game.genre}</span>
                    </span>
                  )}
                </span>
                <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
                  <span className="truncate text-sm font-semibold">{game.name}</span>
                  {estimate ? (
                    <>
                      <span className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="font-display text-2xl font-bold tabular-nums sm:text-3xl">~{estimate.fps}</span>
                        <span className="text-xs font-semibold text-muted">FPS</span>
                        <span className="basis-full text-xs whitespace-nowrap text-muted sm:ml-auto sm:basis-auto">{verdict(estimate.fps)}</span>
                      </span>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                        <span className="block h-full rounded-full bg-fg" style={{ width: `${Math.min(100, (estimate.fps / 240) * 100)}%` }} />
                      </span>
                      {estimate.limit !== "gpu" && (
                        <span className="mt-1 text-xs text-muted">{estimate.limit === "cpu" ? "İşlemci sınırlıyor." : `Oyunun kendi sınırı ${game.cap} FPS.`}</span>
                      )}
                      {estimate.notes.map((note) => (
                        <span key={note} className="text-xs text-warn">
                          {note}
                        </span>
                      ))}
                    </>
                  ) : (
                    <span className="text-xs text-muted">FPS için işlemci ve grafik seç.</span>
                  )}
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-xs font-semibold text-muted transition-colors group-hover:text-fg">
                    <ListChecks className="size-3.5" aria-hidden />
                    Sistem gereksinimleri
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <GameRequirementsDialog
        game={open}
        requirements={open ? requirementsFor(open.key, requirements) : null}
        image={open ? gameImages[open.key] : undefined}
        build={build}
        onClose={() => setOpen(null)}
      />
      <details className="mt-6 rounded-xl border border-line p-4 text-sm text-muted">
        <summary className="cursor-pointer font-semibold text-fg">Bu Tahminler Nasıl Hesaplanıyor?</summary>
        <p className="mt-3 leading-relaxed">
          Her oyun için referans bir sistemdeki (GeForce RTX 3060, Ryzen 5 5600, 1080p yüksek ayar) yaklaşık ortalama FPS&apos;i alıyoruz. Seçtiğin ekran kartının
          ve işlemcinin bağımsız testlerdeki göreceli oyun performansıyla bunu ölçekliyor, çözünürlük ve ayar farkını, video belleği ile RAM yetersizliğini
          hesaba katıyoruz. Gerçek sonuç oyun güncellemesine, sürücüye, DLSS / FSR gibi teknolojilere, sıcaklığa ve arka planda çalışan programlara göre
          belirgin şekilde değişebilir. Bu sayılar alışveriş kararı için kabaca bir fikir verir; garanti değildir.
        </p>
        <p className="mt-2 leading-relaxed">Oyun adları sahiplerinin ticari markalarıdır; burada yalnızca performans tahmini için anılır.</p>
      </details>
    </section>
  );
};
