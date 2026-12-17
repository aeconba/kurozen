"use client";

import { ArrowLeft, Link2, ScanSearch, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { applyPlan, detectParts, planChanges, planFromBuild, planFromPart, wizardSelection, type FillChange, type FillPlan, type FillTarget } from "@/lib/catalog-fill";
import { useDb } from "@/lib/client-store";
import { formatDate } from "@/lib/labels";
import { SLOTS, slotLabels, type PcPart, type Slot } from "@/lib/pc-catalog";
import { buildVerdict, resolveSelection, selectionFromParams, type Selection } from "@/lib/pc-wizard";
import { Button, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Checkbox } from "../ui/field";
import { LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { PartPicker } from "../wizard/part-picker";
import { slotIcons, useWizardCatalog } from "../wizard/wizard-data";

export type FillStart = { kind: "part"; part: PcPart } | { kind: "system"; selection: Selection } | { kind: "choose"; mode: "part" | "system" };

type Review = { plan: FillPlan; source: string };

const reviewOf = (plan: FillPlan, source: string): Review => ({ plan, source });

const ticks = (target: FillTarget, plan: FillPlan) => new Set(planChanges(target, plan).filter((change) => change.on).map((change) => change.id));

const ChangeRow = ({ change, checked, onToggle }: { change: FillChange; checked: boolean; onToggle: (on: boolean) => void }) => {
  const long = change.id === "description" || change.id === "summary";
  return (
    <li className="px-4 py-3">
      <Checkbox checked={checked} onChange={onToggle}>
        <span className="block font-semibold text-fg">{change.label}</span>
        {change.overwrite && (
          <span className="mt-0.5 block text-xs text-subtle">
            Şimdiki: <span className="line-through">{change.current}</span>
          </span>
        )}
        <span className={cn("mt-0.5 block text-sm text-fg", long && "line-clamp-4 whitespace-pre-line text-xs text-muted")}>
          {change.id === "description" && change.current ? change.next.slice(change.current.length).trim() : change.next}
        </span>
        {change.hint && <span className="mt-1 block text-xs text-subtle">{change.hint}</span>}
      </Checkbox>
    </li>
  );
};

/**
 * Katalogdan Doldur: pick one part, or a ready system (part by part, a pasted wizard link or a customer's wizard request),
 * see every field it would fill, and apply only the ticked ones. Fields the listing already has stay unticked.
 */
export const CatalogFillDialog = ({
  open,
  start,
  target,
  onClose,
  onApply,
}: {
  open: boolean;
  start: FillStart;
  target: FillTarget;
  onClose: () => void;
  onApply: (next: FillTarget, count: number) => void;
}) => {
  const { parts, ready } = useWizardCatalog();
  const db = useDb();
  const [mode, setMode] = useState<"part" | "system">(start.kind === "choose" ? start.mode : start.kind);
  const [selection, setSelection] = useState<Selection>(start.kind === "system" ? start.selection : {});
  const [review, setReview] = useState<Review | null>(() => (start.kind === "part" ? reviewOf(planFromPart(start.part), start.part.name) : null));
  const [ticked, setTicked] = useState<Set<string>>(() => (review ? ticks(target, review.plan) : new Set()));
  const [picker, setPicker] = useState<Slot | null>(null);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string>();

  const build = useMemo(() => resolveSelection(selection, parts), [selection, parts]);
  const requests = useMemo(
    () => (db?.builds ?? []).filter((request) => request.wizard).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6),
    [db],
  );
  const changes = review ? planChanges(target, review.plan) : [];
  const fills = changes.filter((change) => !change.overwrite);
  const overwrites = changes.filter((change) => change.overwrite);
  const chosen = changes.filter((change) => ticked.has(change.id)).length;

  const show = (next: Review) => {
    setReview(next);
    setTicked(ticks(target, next.plan));
  };
  const toggle = (id: string, on: boolean) =>
    setTicked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const pickSystem = (next: Selection) => {
    setSelection(next);
    setMode("system");
  };
  const previewSystem = () => {
    const plan = planFromBuild(build);
    if (plan) show(reviewOf(plan, [build.cpu?.name, build.gpu?.name].filter(Boolean).join(" + ")));
  };
  const readLink = () => {
    const next = wizardSelection(link, parts);
    if (Object.keys(next).length === 0) {
      setLinkError("Bu bağlantıda sihirbaz parçası bulunamadı. PC Toplama sayfasındaki Paylaş bağlantısını yapıştır.");
      return;
    }
    setLinkError(undefined);
    setLink("");
    pickSystem(next);
  };
  const apply = () => {
    if (!review) return;
    onApply(applyPlan(target, review.plan, ticked), chosen);
  };

  const verdict = review?.plan.checks ? buildVerdict(review.plan.checks) : null;
  const issues = review?.plan.checks?.filter((check) => check.status !== "ok") ?? [];

  const footer = review ? (
    <div className="flex items-center justify-between gap-3">
      <Button variant="ghost" onClick={() => setReview(null)}>
        <ArrowLeft className="size-4" aria-hidden />
        Geri
      </Button>
      <Button onClick={apply} disabled={chosen === 0}>
        {chosen > 0 ? `${chosen} Alanı Doldur` : "Alan Seç"}
      </Button>
    </div>
  ) : mode === "system" ? (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-subtle">{build.cpu ? `${SLOTS.filter((slot) => build[slot]).length} parça seçili` : "En az işlemciyi seç."}</p>
      <Button onClick={previewSystem} disabled={!build.cpu}>
        Önizle
      </Button>
    </div>
  ) : undefined;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Katalogdan Doldur"
        description="Sihirbazın parça kataloğundaki bilgilerle ilanı doldur. Neyin değişeceğini görüp seçersin."
        size="lg"
        footer={footer}
      >
        {!ready ? (
          <LoadingBlock label="Katalog yükleniyor" rows={2} />
        ) : review ? (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              Kaynak: <span className="font-semibold text-fg">{review.source}</span>
            </p>
            {verdict && (
              <Notice tone={verdict.tone === "problem" ? "danger" : verdict.tone === "warn" ? "warn" : "ok"} title={verdict.text}>
                {issues.length > 0 ? (
                  <ul className="flex flex-col gap-1">
                    {issues.map((check) => (
                      <li key={check.key}>
                        <span className="font-semibold">{check.title}.</span> {check.detail}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "Seçilen parçalar birbiriyle uyumlu görünüyor."
                )}
              </Notice>
            )}
            {changes.length === 0 && <Notice title="Değişecek bir şey yok">İlandaki bilgiler katalogdakiyle zaten aynı.</Notice>}
            {fills.length > 0 && (
              <section aria-label="Doldurulacak alanlar">
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Doldurulacak alanlar</h3>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {fills.map((change) => (
                    <ChangeRow key={change.id} change={change} checked={ticked.has(change.id)} onToggle={(on) => toggle(change.id, on)} />
                  ))}
                </ul>
              </section>
            )}
            {overwrites.length > 0 && (
              <section aria-label="Dolu alanlar">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Dolu alanlar</h3>
                  <button
                    type="button"
                    onClick={() => setTicked((current) => new Set([...current, ...overwrites.map((change) => change.id)]))}
                    className="text-xs font-semibold text-muted underline-offset-2 hover:text-fg hover:underline"
                  >
                    Hepsinin üzerine yaz
                  </button>
                </div>
                <p className="mb-2 text-xs text-subtle">İlanda farklı bir değer var. İşaretlemezsen olduğu gibi kalır.</p>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {overwrites.map((change) => (
                    <ChangeRow key={change.id} change={change} checked={ticked.has(change.id)} onToggle={(on) => toggle(change.id, on)} />
                  ))}
                </ul>
              </section>
            )}
            {review.plan.manual.length > 0 && (
              <Notice title="Elle girmen gerekenler">
                Katalogda olmayan, ürüne göre değişen bilgiler: {review.plan.manual.join(", ")}. Ayrıntılar bölümünden gir.
              </Notice>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div role="group" aria-label="Ne satıyorsun?" className="grid grid-cols-2 gap-1 rounded-lg bg-raised p-1">
              {(
                [
                  ["part", "Tek Parça"],
                  ["system", "Hazır Sistem"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "h-9 rounded-md font-display text-sm font-semibold transition-colors",
                    mode === value ? "bg-canvas text-fg shadow-sm" : "text-muted hover:text-fg",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "part" ? (
              <section aria-label="Parça türü">
                <p className="mb-3 text-sm text-muted">Parçanın türünü seç, sonra modeli bul.</p>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SLOTS.map((slot) => {
                    const Icon = slotIcons[slot];
                    const count = parts.filter((part) => part.slot === slot).length;
                    return (
                      <li key={slot}>
                        <button
                          type="button"
                          onClick={() => setPicker(slot)}
                          className="flex h-full w-full flex-col items-start gap-2 rounded-xl border border-line p-3 text-left transition-colors hover:border-fg"
                        >
                          <Icon className="size-5 text-muted" aria-hidden />
                          <span className="text-sm font-semibold">{slotLabels[slot]}</span>
                          <span className="text-xs text-subtle tabular-nums">{count} model</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : (
              <>
                <section aria-label="Sistemin parçaları">
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {SLOTS.map((slot) => {
                      const Icon = slotIcons[slot];
                      const part = build[slot];
                      return (
                        <li key={slot} className="flex items-center gap-3 px-4 py-2.5">
                          <Icon className="size-4 shrink-0 text-subtle" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-subtle">{slotLabels[slot]}</p>
                            <p className={cn("truncate text-sm", part ? "font-semibold" : "text-muted")}>{part?.name ?? "Seçilmedi"}</p>
                          </div>
                          <Button variant="secondary" size="sm" onClick={() => setPicker(slot)} aria-label={`${slotLabels[slot]} ${part ? "değiştir" : "seç"}`}>
                            {part ? "Değiştir" : "Seç"}
                          </Button>
                          {part && (
                            <IconButton
                              label={`${slotLabels[slot]} kaldır`}
                              onClick={() =>
                                setSelection((current) => {
                                  const next = { ...current };
                                  delete next[slot];
                                  return next;
                                })
                              }
                              className="size-9"
                            >
                              <X className="size-4" aria-hidden />
                            </IconButton>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section aria-label="Sihirbaz bağlantısı">
                  <label htmlFor="fill-link" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
                    <Link2 className="size-4 text-subtle" aria-hidden />
                    Sihirbaz bağlantısından al
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="fill-link"
                      value={link}
                      onChange={(event) => setLink(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          readLink();
                        }
                      }}
                      placeholder="https://…/pc-toplama/?cpu=…"
                      aria-invalid={Boolean(linkError)}
                      aria-describedby={linkError ? "fill-link-error" : undefined}
                      className={inputClass(Boolean(linkError), "min-w-0 flex-1")}
                    />
                    <Button variant="secondary" onClick={readLink} disabled={!link.trim()}>
                      Parçaları Al
                    </Button>
                  </div>
                  {linkError && (
                    <p id="fill-link-error" className="mt-1.5 text-[13px] font-medium text-danger">
                      {linkError}
                    </p>
                  )}
                </section>

                {requests.length > 0 && (
                  <section aria-label="Sihirbazdan gelen talepler">
                    <h3 className="mb-2 text-sm font-semibold">Sihirbazdan gelen talepler</h3>
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {requests.map((request) => (
                        <li key={request.id}>
                          <button
                            type="button"
                            onClick={() => pickSystem(selectionFromParams(new URLSearchParams(request.wizard), parts))}
                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-raised"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{request.parts?.slice(0, 2).map((part) => part.name).join(" + ") || request.name}</span>
                              <span className="block text-xs text-subtle">
                                {request.name} · {formatDate(request.createdAt)}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-muted">Kullan</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </Dialog>
      <PartPicker
        slot={picker}
        parts={parts}
        build={mode === "system" ? build : {}}
        selectedId={picker && mode === "system" ? selection[picker] : undefined}
        onPick={(part) => {
          if (mode === "system") setSelection((current) => ({ ...current, [part.slot]: part.id }));
          else show(reviewOf(planFromPart(part), part.name));
        }}
        onClose={() => setPicker(null)}
      />
    </>
  );
};

/** Under a new listing's title: "this names a catalog model, fill from it?" One suggestion per set of parts until dismissed. */
export const CatalogMatch = ({ title, onFill }: { title: string; onFill: (start: FillStart) => void }) => {
  const { parts } = useWizardCatalog();
  const deferred = useDeferredValue(title);
  const found = useMemo(() => detectParts(deferred, parts), [deferred, parts]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const key = found.map((part) => part.id).join("|");
  if (found.length === 0 || dismissed.includes(key)) return null;
  const system = found.length >= 2;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface px-3 py-2.5" role="status">
      <ScanSearch className="size-4 shrink-0 text-muted" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-muted">
        Katalogda bulundu: <span className="font-semibold text-fg">{found.map((part) => part.name).join(" + ")}</span>
      </p>
      <Button
        size="sm"
        variant="secondary"
        onClick={() =>
          onFill(system ? { kind: "system", selection: Object.fromEntries(found.map((part) => [part.slot, part.id])) } : { kind: "part", part: found[0]! })
        }
      >
        Bilgileri Doldur
      </Button>
      <IconButton label="Öneriyi kapat" onClick={() => setDismissed((current) => [...current, key])} className="size-9 shrink-0">
        <X className="size-4" aria-hidden />
      </IconButton>
    </div>
  );
};
