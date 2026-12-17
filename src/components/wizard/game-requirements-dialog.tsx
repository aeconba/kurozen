"use client";

import { ExternalLink } from "lucide-react";
import {
  checkedText,
  SPEC_FIELDS,
  type GameRequirements,
  type SpecKey,
} from "@/lib/game-requirements";
import type { Game, Resolved } from "@/lib/pc-wizard";
import { PhotoView } from "../photo";
import { Dialog } from "../ui/dialog";
import { Notice } from "../ui/states";

const sizeText = (gb: number) =>
  gb >= 1000 ? `${Number((gb / 1000).toFixed(1))} TB` : `${gb} GB`;

/** What the visitor picked, in the same rows as the requirements; empty when that slot is not chosen. */
const chosen = (build: Resolved): Partial<Record<SpecKey, string>> => ({
  cpu: build.cpu?.name,
  gpu:
    build.gpu?.name ??
    (build.cpu?.igpu ? "İşlemcinin dahili grafiği" : undefined),
  ram: build.ram ? `${build.ram.capacity} GB` : undefined,
  storage: build.storage
    ? `${sizeText(build.storage.capacity)} ${build.storage.kind}`
    : undefined,
});

type Props = {
  game: Game | null;
  requirements: GameRequirements | null;
  image?: string;
  build: Resolved;
  onClose: () => void;
};

/** A game's official minimum and recommended requirements, next to the parts the visitor chose. */
export const GameRequirementsDialog = ({
  game,
  requirements,
  image,
  build,
  onClose,
}: Props) => {
  const mine = chosen(build);
  const showMine = Object.values(mine).some(Boolean);
  const empty = !requirements?.min && !requirements?.rec;

  return (
    <Dialog
      open={game !== null}
      onClose={onClose}
      title={game?.name ?? ""}
      description={game?.genre}
      size="lg"
    >
      {game && (
        <div className="flex flex-col gap-5">
          {image && (
            <div className="aspect-[460/215] overflow-hidden rounded-lg bg-inverse">
              <PhotoView
                photo={{ kind: "server", id: image, alt: game.name }}
                alt={game.name}
                sizes="(min-width: 768px) 720px, 100vw"
                className="h-full"
                imgClassName="h-full w-full object-cover"
              />
            </div>
          )}

          {empty ? (
            <Notice tone="info">
              Bu oyunun gereksinimlerini yayıncı sık güncelliyor; güncel listeyi
              resmi sayfada görebilirsin. Bağlantı aşağıda.
            </Notice>
          ) : (
            <>
              <dl className="flex flex-col divide-y divide-line border-t border-line text-sm sm:hidden">
                {SPEC_FIELDS.map(({ key, label }) => (
                  <div key={key} className="py-3">
                    <dt className="text-xs font-semibold text-muted">
                      {label}
                    </dt>
                    {(["min", "rec"] as const).map((tier) => (
                      <dd
                        key={tier}
                        className="mt-1.5 grid grid-cols-[5.5rem_1fr] gap-2 leading-relaxed"
                      >
                        <span className="text-xs text-subtle">
                          {tier === "min" ? "En düşük" : "Önerilen"}
                        </span>
                        {requirements?.[tier]?.[key] ? (
                          <span>{requirements[tier]?.[key]}</span>
                        ) : (
                          <span className="text-subtle">Resmi sayfada</span>
                        )}
                      </dd>
                    ))}
                    {mine[key] && (
                      <dd className="mt-1.5 grid grid-cols-[5.5rem_1fr] gap-2 leading-relaxed font-medium">
                        <span className="text-xs font-normal text-subtle">
                          Senin seçimin
                        </span>
                        <span>{mine[key]}</span>
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
              <div className="hidden sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">
                    {game.name} sistem gereksinimleri
                  </caption>
                  <thead>
                    <tr className="border-b border-line text-xs tracking-wide text-muted uppercase">
                      <th scope="col" className="w-28 py-2 pr-3 font-semibold">
                        <span className="sr-only">Parça</span>
                      </th>
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        En Düşük
                      </th>
                      <th scope="col" className="py-2 pr-3 font-semibold">
                        Önerilen
                      </th>
                      {showMine && (
                        <th scope="col" className="py-2 font-semibold">
                          Senin Seçimin
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {SPEC_FIELDS.map(({ key, label }) => (
                      <tr key={key} className="align-top">
                        <th
                          scope="row"
                          className="py-3 pr-3 text-xs font-semibold text-muted"
                        >
                          {label}
                        </th>
                        {(["min", "rec"] as const).map((tier) => {
                          const value = requirements?.[tier]?.[key];
                          return (
                            <td
                              key={tier}
                              className="py-3 pr-3 leading-relaxed"
                            >
                              {value ?? (
                                <span className="text-subtle">
                                  Resmi sayfada
                                </span>
                              )}
                            </td>
                          );
                        })}
                        {showMine && (
                          <td className="py-3 leading-relaxed font-medium">
                            {mine[key] ?? (
                              <span className="text-subtle">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {requirements?.note && (
            <p className="text-sm text-muted">{requirements.note}</p>
          )}

          <div className="flex flex-col gap-2 border-t border-line pt-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
            {requirements && (
              <a
                href={requirements.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-fg underline-offset-4 hover:underline"
              >
                {requirements.source.label}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
            {requirements && (
              <span>Son kontrol: {checkedText(requirements.checked)}</span>
            )}
          </div>
          <p className="text-xs text-subtle">
            Gereksinimler yayıncının açıkladığı listedir; güncellemelerle
            değişebilir. Satın almadan önce resmi sayfayı kontrol et. Oyun
            adları ve görselleri sahiplerinin ticari markalarıdır.
          </p>
        </div>
      )}
    </Dialog>
  );
};
