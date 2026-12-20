"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Link2, RotateCcw, Save, Send, X, XCircle } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import { SLOTS, slotLabels, type PcPart, type Slot } from "@/lib/pc-catalog";
import { presets } from "@/lib/pc-presets";
import { buildVerdict, checkBuild, powerEstimate, resolveSelection, selectionFromParams, selectionToQuery, systemScore, type CheckStatus, type Selection } from "@/lib/pc-wizard";
import { BuildRequestForm } from "../builds/build-request-form";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { FpsGrid } from "./fps-grid";
import { PartPicker } from "./part-picker";
import { partSpecs, slotIcons, useWizardCatalog } from "./wizard-data";

const OPTIONAL: Slot[] = ["gpu", "case", "cooler"];

const statusIcon: Record<CheckStatus, { icon: typeof CheckCircle2; className: string; label: string }> = {
  ok: { icon: CheckCircle2, className: "text-ok", label: "Uyumlu" },
  warn: { icon: AlertTriangle, className: "text-warn", label: "Dikkat" },
  problem: { icon: XCircle, className: "text-danger", label: "Sorun" },
};

const Bar = ({ label, value }: { label: string; value: number }) => (
  <div>
    <div className="flex justify-between text-xs">
      <span className="text-muted">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
      <div className="h-full rounded-full bg-fg" style={{ width: `${value}%` }} />
    </div>
  </div>
);

/** PC Toplama Sihirbazı: pick parts, see what fits, a score and estimated FPS; save it or send it to us. */
export const PcWizard = () => {
  const catalog = useWizardCatalog();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { session, ready } = useSession();
  const toast = useToast();
  const selection = useMemo(() => selectionFromParams(params, catalog.parts), [params, catalog.parts]);
  const savedId = params.get("kayit");
  const savedName = params.get("ad") ?? "";
  const build = useMemo(() => resolveSelection(selection, catalog.parts), [selection, catalog.parts]);
  const checks = useMemo(() => checkBuild(build), [build]);
  const score = systemScore(build);
  const power = powerEstimate(build);
  const [picking, setPicking] = useState<Slot | null>(null);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = (next: Selection, extra: Record<string, string> = {}) => {
    const query = new URLSearchParams(selectionToQuery(next));
    for (const [key, value] of Object.entries(extra)) if (value) query.set(key, value);
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  };
  const keep = () => ({ kayit: savedId ?? "", ad: savedName });
  const pick = (part: PcPart) => go({ ...selection, [part.slot]: part.id }, keep());
  const remove = (slot: Slot) => {
    const { [slot]: _gone, ...rest } = selection;
    go(rest, keep());
  };

  const chosen = SLOTS.filter((slot) => build[slot]).length;
  const required = SLOTS.filter((slot) => !OPTIONAL.includes(slot));
  const requiredDone = required.filter((slot) => build[slot]).length;
  const verdict = buildVerdict(checks);
  const toneText = { ok: "text-ok", warn: "text-warn", problem: "text-danger" }[verdict.tone];
  const VerdictIcon = statusIcon[verdict.tone].icon;
  const parts = SLOTS.flatMap((slot) => {
    const part = build[slot];
    return part ? [{ slot, name: part.name }] : [];
  });
  const query = selectionToQuery(selection);

  const copy = async () => {
    const url = `${window.location.origin}${pathname}${query ? `?${query}` : ""}`;
    try {
      await navigator.clipboard.writeText(url);
      toast("Bağlantı kopyalandı");
    } catch {
      toast("Kopyalanamadı; adres çubuğundaki bağlantıyı paylaşabilirsin.", "danger");
    }
  };

  const save = async () => {
    if (name.trim().length === 0) {
      setError("Sistemine bir ad ver.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ build: { id: string; name: string } }>("wizard/save", { build: { id: savedId ?? undefined, name: name.trim(), selection } });
      setSaving(false);
      toast(savedId ? "Sistem güncellendi" : "Sistem hesabına kaydedildi");
      go(selection, { kayit: result.build.id, ad: result.build.name });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const here = `${pathname}${params.size ? `?${params}` : ""}`;

  return (
    <div className="grid gap-10 pt-10 pb-28 lg:grid-cols-[1fr_340px] lg:gap-12 lg:pb-10">
      <div className="min-w-0">
        <section aria-labelledby="parcalar-baslik">
          <div className="flex items-center justify-between gap-3">
            <h2 id="parcalar-baslik" className="font-display text-2xl font-bold tracking-tight">
              Parçalar
            </h2>
            {chosen > 0 && (
              <Button variant="ghost" size="sm" onClick={() => go({})}>
                <RotateCcw className="size-4" aria-hidden />
                Baştan Başla
              </Button>
            )}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden>
              <div className="h-full rounded-full bg-fg transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(requiredDone / required.length) * 100}%` }} />
            </div>
            <p className="shrink-0 text-xs text-muted" data-testid="ilerleme">
              Temel parçalar <span className="font-semibold text-fg tabular-nums">{requiredDone}/{required.length}</span>
            </p>
          </div>

          {chosen === 0 && (
            <div className="mt-5">
              <p className="text-sm font-semibold">Hazır bir sistemle başla</p>
              <p className="mt-0.5 text-xs text-muted">Uyumlu parçalarla dolu gelir; sonra istediğin parçayı değiştirirsin.</p>
              <ul className="mt-3 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                {presets.map((preset) => (
                  <li key={preset.key} className="bg-canvas">
                    <button
                      type="button"
                      onClick={() => go(preset.selection)}
                      className="group flex h-full w-full flex-col gap-1 p-4 text-left transition-colors hover:bg-raised"
                    >
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                        {preset.title}
                        <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                      </span>
                      <span className="text-xs leading-relaxed text-muted">{preset.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm font-semibold">Ya da parçaları tek tek seç</p>
            </div>
          )}

          <ul className="mt-4 flex flex-col divide-y divide-line rounded-2xl border border-line">
            {SLOTS.map((slot) => {
              const part = build[slot];
              const Icon = slotIcons[slot];
              return (
                <li key={slot} data-slot={slot} className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5">
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg border", part ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted")}>
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold tracking-wide text-muted uppercase">{slotLabels[slot]}</p>
                    {part ? (
                      <>
                        <p className="text-sm leading-snug font-semibold sm:truncate sm:text-[15px]">{part.name}</p>
                        <p className="line-clamp-2 text-xs text-muted sm:truncate">{partSpecs(part).join(" · ")}</p>
                      </>
                    ) : (
                      <p className="text-sm text-subtle">{OPTIONAL.includes(slot) ? "İsteğe bağlı" : "Seçilmedi"}</p>
                    )}
                  </div>
                  <Button variant={part ? "secondary" : "primary"} size="sm" onClick={() => setPicking(slot)} aria-label={`${slotLabels[slot]} ${part ? "değiştir" : "seç"}`}>
                    {part ? "Değiştir" : "Seç"}
                  </Button>
                  {part && (
                    <IconButton label={`${slotLabels[slot]} kaldır`} onClick={() => remove(slot)} className="size-9">
                      <X className="size-4" aria-hidden />
                    </IconButton>
                  )}
                </li>
              );
            })}
          </ul>
          {!catalog.ready && <p className="mt-2 text-xs text-subtle">Mağazanın eklediği parçalar yükleniyor…</p>}
        </section>

        <section aria-labelledby="uyum-baslik" className="mt-12">
          <h2 id="uyum-baslik" className="font-display text-2xl font-bold tracking-tight">
            Uyumluluk Kontrolü
          </h2>
          {chosen === 0 ? (
            <p className="mt-3 text-sm text-muted">Parça seçtikçe soket, bellek, kasa, soğutucu ve güç uyumunu burada görürsün.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {checks.map((check) => {
                const status = statusIcon[check.status];
                return (
                  <li key={check.key} data-check={check.key} data-status={check.status} className="flex gap-3 rounded-xl border border-line p-4">
                    <status.icon className={cn("mt-0.5 size-5 shrink-0", status.className)} aria-label={status.label} />
                    <div>
                      <p className="text-sm font-semibold">{check.title}</p>
                      <p className="mt-0.5 text-sm text-muted">{check.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-subtle">
            Kontroller üreticilerin yayımladığı soket, bellek, boyut ve güç bilgilerine dayanır. Kart uzunluğu, soğutucu yüksekliği gibi ölçüleri ayrıca
            kasanın sayfasından kontrol et; istersen talep gönder, biz bakalım.
          </p>
        </section>

        <FpsGrid build={build} gameImages={catalog.gameImages} requirements={catalog.requirements} />
      </div>

      <aside id="sistem-ozeti" aria-label="Sistem özeti" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-line p-5 sm:p-6">
          <p className="eyebrow">Sistem Skoru</p>
          {score ? (
            <>
              <p className="mt-2 flex items-baseline gap-1">
                <span className="font-display text-6xl font-black tabular-nums" data-testid="sistem-skoru">
                  {score.score}
                </span>
                <span className="text-lg font-semibold text-muted">/100</span>
              </p>
              <p className="mt-1 font-semibold">{score.tier}</p>
              <div className="mt-4 flex flex-col gap-3">
                <Bar label={build.gpu ? "Ekran kartı" : "Dahili grafik"} value={score.gpu} />
                <Bar label="İşlemci" value={score.cpu} />
              </div>
              {score.balance && <p className="mt-3 text-xs leading-relaxed text-muted">{score.balance}</p>}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Skor için önce bir işlemci seç.</p>
          )}
          {power && (
            <p className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              Tahmini en yüksek çekiş <span className="font-semibold text-fg">{power.draw} W</span>, önerilen güç kaynağı en az{" "}
              <span className="font-semibold text-fg">{power.recommended} W</span>.
            </p>
          )}
          {chosen > 0 && (
            <p className={cn("mt-4 flex items-center gap-2 text-sm font-semibold", toneText)} role="status">
              <VerdictIcon className="size-4" aria-hidden />
              {verdict.text}
            </p>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-subtle">Skor ve FPS tahminidir, garanti değildir.</p>

          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={() => setSending(true)} disabled={chosen === 0}>
              <Send className="size-4" aria-hidden />
              Bu Sistemi Talep Et
            </Button>
            {serverMode &&
              ready &&
              (session ? (
                <Button
                  variant="secondary"
                  disabled={chosen === 0}
                  onClick={() => {
                    setName(savedName || "Oyun Sistemim");
                    setError(null);
                    setSaving(true);
                  }}
                >
                  <Save className="size-4" aria-hidden />
                  {savedId ? "Kaydı Güncelle" : "Hesabıma Kaydet"}
                </Button>
              ) : (
                <ButtonLink variant="secondary" href={`/giris/?sonra=${encodeURIComponent(here)}`}>
                  <Save className="size-4" aria-hidden />
                  Kaydetmek İçin Giriş Yap
                </ButtonLink>
              ))}
            <Button variant="ghost" onClick={copy} disabled={chosen === 0}>
              <Link2 className="size-4" aria-hidden />
              Bağlantıyı Kopyala
            </Button>
          </div>
        </div>
        <p className="mt-3 px-1 text-xs leading-relaxed text-subtle">
          Katalogda fiyat yok; talep gönderirsen bu parçalarla ya da eldeki ikinci el dengi parçalarla teklif hazırlarız.
        </p>
        {build.cpu && (
          <Link
            href={`/sistemini-yukselt/${query ? `?${query}` : ""}`}
            className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm transition-colors hover:border-line-strong"
          >
            <span>
              <span className="block font-semibold">Bu Sistemi Yükselt</span>
              <span className="block text-xs text-muted">Hangi parça en çok FPS kazandırır, gör.</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
          </Link>
        )}
      </aside>

      {chosen > 0 && (
        <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {score ? (
                  <>
                    Skor <span className="tabular-nums">{score.score}</span>/100
                  </>
                ) : (
                  "Skor için işlemci seç"
                )}
              </p>
              <p className={cn("text-xs", toneText)}>{verdict.text}
              </p>
            </div>
            <a href="#sistem-ozeti" className="text-sm font-semibold underline underline-offset-2">
              Özet
            </a>
            <Button size="sm" onClick={() => setSending(true)}>
              Talep Et
            </Button>
          </div>
        </div>
      )}

      <PartPicker slot={picking} parts={catalog.parts} build={build} selectedId={picking ? selection[picking] : undefined} onPick={pick} onClose={() => setPicking(null)} />

      <Dialog open={sending} onClose={() => setSending(false)} title="Bu Sistemi Talep Et" description="Seçtiğin parçalarla birlikte bize ulaşır; bütçene göre öneri hazırlarız." size="lg">
        {sending && <BuildRequestForm parts={parts} wizard={query} />}
      </Dialog>

      <Dialog
        open={saving}
        onClose={() => setSaving(false)}
        title={savedId ? "Kaydı Güncelle" : "Hesabıma Kaydet"}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSaving(false)}>
              Vazgeç
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Sistemin adı" hint="Hesabım'da bu adla görünür.">
            {(props) => <input {...props} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} className={inputClass(false)} />}
          </Field>
          {error && (
            <Notice tone="danger" live>
              {error}
            </Notice>
          )}
        </div>
      </Dialog>
    </div>
  );
};

export const PcWizardFallback = () => <LoadingBlock label="Sihirbaz yükleniyor" rows={6} />;
