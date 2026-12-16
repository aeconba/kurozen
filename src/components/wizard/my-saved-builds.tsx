"use client";

import { Cpu } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import { buildVerdict, checkBuild, resolveSelection, selectionToQuery, systemScore, type Selection } from "@/lib/pc-wizard";
import { Button, ButtonLink } from "../ui/button";
import { useToast } from "../ui/toast";
import { useWizardCatalog } from "./wizard-data";

type SavedBuild = { id: string; name: string; selection: Selection; createdAt: string; updatedAt: string };

/** The wizard address that reopens a saved build (and updates it on save). */
export const savedBuildHref = (build: SavedBuild) => {
  const query = new URLSearchParams(selectionToQuery(build.selection));
  query.set("kayit", build.id);
  query.set("ad", build.name);
  return `/pc-toplama/?${query}`;
};

/** Hesabım → "Kayıtlı Sistemlerim": builds saved from the PC Toplama Sihirbazı. Server build only. */
export const MySavedBuilds = () => {
  const catalog = useWizardCatalog();
  const toast = useToast();
  const [builds, setBuilds] = useState<SavedBuild[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    let alive = true;
    apiGet<{ builds: SavedBuild[] }>("wizard/builds")
      .then((result) => alive && setBuilds(result.builds))
      .catch(() => alive && setBuilds([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!serverMode || builds === null) return null;

  const remove = async (build: SavedBuild) => {
    setBusy(build.id);
    try {
      await apiPost("wizard/delete", { id: build.id });
      setBuilds((current) => current?.filter((item) => item.id !== build.id) ?? null);
      toast("Kayıtlı sistem silindi");
    } catch (error) {
      toast(errorText(error), "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="kayitli-sistemlerim" aria-labelledby="kayitli-sistemler" className="scroll-mt-32">
      <h2 id="kayitli-sistemler" className="font-display text-2xl font-bold">
        Kayıtlı Sistemlerim
      </h2>
      <p className="mt-1 text-sm text-muted">PC Toplama Sihirbazı&apos;nda kaydettiğin sistemler. Açıp değiştirebilir ya da bize talep olarak gönderebilirsin.</p>
      {builds.length === 0 ? (
        <div className="mt-5 flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong p-5 text-sm text-muted">
          Henüz kayıtlı sistemin yok.
          <ButtonLink href="/pc-toplama/" size="sm">
            Sihirbazı Aç
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-5 flex flex-col gap-3">
          {builds.map((build) => {
            const parts = resolveSelection(build.selection, catalog.parts);
            const score = systemScore(parts);
            const verdict = buildVerdict(checkBuild(parts));
            const summary = [parts.cpu?.name, parts.gpu?.name].filter(Boolean).join(" · ");
            return (
              <li key={build.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 gap-3">
                  <Cpu className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <Link href={savedBuildHref(build)} className="font-display font-bold leading-snug underline-offset-4 hover:underline">
                      {build.name}
                    </Link>
                    <p className="mt-1 text-sm text-muted">{summary || "Parça seçilmemiş"}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-subtle tabular-nums">
                      {score && <span>Skor {score.score}/100</span>}
                      <span>{verdict.text}</span>
                      <span>{formatDate(build.updatedAt)}</span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 self-start sm:self-center">
                  <ButtonLink href={savedBuildHref(build)} variant="secondary" size="sm">
                    Aç
                  </ButtonLink>
                  <Button variant="ghost" size="sm" className="border border-line" disabled={busy === build.id} aria-label={`Sil: ${build.name}`} onClick={() => void remove(build)}>
                    Sil
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
