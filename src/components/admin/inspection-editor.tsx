"use client";

import { ClipboardCheck, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { inspectionTemplate, itemId, resultLabel } from "@/lib/inspection";
import type { Inspection, InspectionItem, ListingCategory, Photo } from "@/lib/types";
import { PhotoPicker } from "../offers/photo-picker";
import { Button, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Field } from "../ui/field";
import { inputClass } from "../ui/styles";
import { Panel } from "./admin-ui";

export const MAX_REPORT_PHOTOS = 8;

const today = () => new Date().toISOString().slice(0, 10);

/** A new, empty report dated today and signed by the admin on duty. */
export const newInspection = (checkedBy: string): Inspection => ({ checkedAt: today(), checkedBy, items: [], photos: [] });

/** Problems that stop the listing from saving. Items without a title are dropped silently instead. */
export const inspectionErrors = (report: Inspection | null): string[] => {
  if (!report) return [];
  const problems: string[] = [];
  const items = report.items.filter((item) => item.label.trim());
  if (items.length === 0) problems.push("Kontrol raporunda en az bir madde olmalı ya da raporu kaldır.");
  if (!report.checkedBy.trim()) problems.push("Raporu kimin kontrol ettiğini yaz.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(report.checkedAt) || report.checkedAt > today()) problems.push("Kontrol tarihi bugünden ileri olamaz.");
  if (items.some((item) => item.result !== "ok" && !item.note?.trim() && !item.value?.trim()))
    problems.push("Not var ya da Sorunlu işaretli maddelere ne olduğunu yaz.");
  return problems;
};

/** The report as saved: trimmed, empty optional fields removed. */
export const cleanInspection = (report: Inspection | null, photos: Photo[]): Inspection | undefined => {
  if (!report) return undefined;
  const items = report.items
    .filter((item) => item.label.trim())
    .map((item) => {
      const clean: InspectionItem = { id: item.id, label: item.label.trim(), result: item.result };
      if (item.value?.trim()) clean.value = item.value.trim();
      if (item.note?.trim()) clean.note = item.note.trim();
      return clean;
    });
  if (items.length === 0) return undefined;
  return {
    checkedAt: report.checkedAt,
    checkedBy: report.checkedBy.trim(),
    items,
    photos,
    ...(report.summary?.trim() ? { summary: report.summary.trim() } : {}),
  };
};

const results: InspectionItem["result"][] = ["ok", "note", "fail"];
const resultTone: Record<InspectionItem["result"], string> = {
  ok: "peer-checked:border-ok peer-checked:bg-ok-soft peer-checked:text-ok",
  note: "peer-checked:border-warn peer-checked:bg-warn-soft peer-checked:text-warn",
  fail: "peer-checked:border-danger peer-checked:bg-danger-soft peer-checked:text-danger",
};

const ItemRow = ({
  item,
  onChange,
  onRemove,
}: {
  item: InspectionItem;
  onChange: (item: InspectionItem) => void;
  onRemove: () => void;
}) => {
  const name = useId();
  return (
    <li className="flex flex-col gap-3 px-5 py-4" data-inspection-item={item.id}>
      <div className="flex items-start gap-2">
        <input
          aria-label="Madde başlığı"
          value={item.label}
          maxLength={80}
          onChange={(event) => onChange({ ...item, label: event.target.value })}
          className={inputClass(!item.label.trim(), "font-semibold")}
        />
        <IconButton label={`${item.label || "Madde"} maddesini kaldır`} onClick={onRemove} className="size-11 shrink-0 text-danger">
          <Trash2 className="size-4" aria-hidden />
        </IconButton>
      </div>
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <fieldset>
          <legend className="sr-only">{item.label || "Madde"} sonucu</legend>
          <div className="flex gap-1.5">
            {results.map((result) => (
              <label key={result} className="relative">
                <input
                  type="radio"
                  name={name}
                  checked={item.result === result}
                  onChange={() => onChange({ ...item, result })}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex h-10 cursor-pointer items-center rounded-md border border-line px-3 text-sm font-medium text-muted transition-colors hover:border-line-strong peer-focus-visible:ring-2 peer-focus-visible:ring-fg",
                    resultTone[result],
                  )}
                >
                  {resultLabel[result]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <input
          aria-label={`${item.label || "Madde"}: ölçülen değer`}
          placeholder="Ölçülen değer, ör. 71 °C, %94, 13.520 puan"
          value={item.value ?? ""}
          maxLength={60}
          onChange={(event) => onChange({ ...item, value: event.target.value })}
          className={inputClass(false)}
        />
      </div>
      <input
        aria-label={`${item.label || "Madde"}: not`}
        placeholder="Not (isteğe bağlı), ör. 30 dakika FurMark, ses yok"
        value={item.note ?? ""}
        maxLength={200}
        onChange={(event) => onChange({ ...item, note: event.target.value })}
        className={inputClass(false, "text-sm")}
      />
    </li>
  );
};

/** The inspection report part of the listing editor. */
export const InspectionEditor = ({
  report,
  category,
  onChange,
  onRemovePhoto,
  checkedBy,
}: {
  report: Inspection | null;
  category: ListingCategory;
  onChange: (report: Inspection | null) => void;
  onRemovePhoto: (photo: Photo) => void;
  /** Name for a new report: the admin on duty. */
  checkedBy: string;
}) => {
  const [custom, setCustom] = useState("");
  if (!report) {
    return (
      <Panel title="Kontrol raporu">
        <div className="flex flex-col items-start gap-3 p-5">
          <p className="text-sm text-muted">
            Ürünü hangi testlerden geçirdiğini, ölçtüğün değerlerle yaz. Sitede ilanın içinde ve yazdırılabilir rapor
            sayfasında görünür; yalnızca eklediğin maddeler yayımlanır.
          </p>
          <Button variant="secondary" onClick={() => onChange(newInspection(checkedBy))}>
            <ClipboardCheck className="size-4" aria-hidden />
            Kontrol raporu ekle
          </Button>
        </div>
      </Panel>
    );
  }

  const taken = report.items.map((item) => item.id);
  const used = new Set(report.items.map((item) => item.label.trim().toLocaleLowerCase("tr")));
  const suggestions = inspectionTemplate(category).filter((label) => !used.has(label.toLocaleLowerCase("tr")));
  const add = (label: string) => {
    if (!label.trim() || report.items.length >= 40) return;
    onChange({ ...report, items: [...report.items, { id: itemId(label, taken), label: label.trim(), result: "ok" }] });
  };
  const update = (index: number, item: InspectionItem) =>
    onChange({ ...report, items: report.items.map((current, i) => (i === index ? item : current)) });

  return (
    <Panel
      title="Kontrol raporu"
      action={
        <Button size="sm" variant="ghost" className="text-danger" onClick={() => onChange(null)}>
          Raporu kaldır
        </Button>
      }
    >
      <div className="grid gap-4 border-b border-line p-5 sm:grid-cols-2">
        <Field label="Kontrol tarihi">
          {(props) => (
            <input
              {...props}
              type="date"
              max={today()}
              value={report.checkedAt}
              onChange={(event) => onChange({ ...report, checkedAt: event.target.value })}
              className={inputClass(false)}
            />
          )}
        </Field>
        <Field label="Kontrol eden">
          {(props) => (
            <input
              {...props}
              maxLength={80}
              value={report.checkedBy}
              onChange={(event) => onChange({ ...report, checkedBy: event.target.value })}
              className={inputClass(!report.checkedBy.trim())}
            />
          )}
        </Field>
      </div>

      {suggestions.length > 0 && (
        <div className="border-b border-line p-5">
          <p className="text-xs font-medium text-muted">Yaptığın testleri ekle</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => add(label)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm hover:border-fg focus-visible:ring-2 focus-visible:ring-fg focus-visible:outline-none"
              >
                <Plus className="size-3.5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {report.items.length > 0 ? (
        <ol className="divide-y divide-line border-b border-line">
          {report.items.map((item, index) => (
            <ItemRow
              key={item.id}
              item={item}
              onChange={(next) => update(index, next)}
              onRemove={() => onChange({ ...report, items: report.items.filter((_, i) => i !== index) })}
            />
          ))}
        </ol>
      ) : (
        <p className="border-b border-line px-5 py-4 text-sm text-muted">Henüz madde yok. Yukarıdan ya da aşağıdan ekle.</p>
      )}

      <div className="flex flex-col gap-5 p-5">
        <div className="flex gap-2">
          <input
            aria-label="Özel madde"
            placeholder="Başka bir test, ör. 4K video oynatma"
            value={custom}
            maxLength={80}
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add(custom);
                setCustom("");
              }
            }}
            className={inputClass(false)}
          />
          <Button
            variant="secondary"
            disabled={!custom.trim()}
            onClick={() => {
              add(custom);
              setCustom("");
            }}
          >
            Ekle
          </Button>
        </div>
        <PhotoPicker
          label="Test ekranları (isteğe bağlı)"
          photos={report.photos}
          max={MAX_REPORT_PHOTOS}
          cover={false}
          onChange={(photos) => onChange({ ...report, photos })}
          onRemove={onRemovePhoto}
          altPrefix="Test ekranı"
        />
        <Field label="Özet" optional hint="Alıcıya tek cümlede ne söylemek istersin?">
          {(props) => (
            <textarea
              {...props}
              rows={2}
              maxLength={400}
              value={report.summary ?? ""}
              onChange={(event) => onChange({ ...report, summary: event.target.value })}
              className={inputClass(false, "min-h-0 py-2.5")}
            />
          )}
        </Field>
      </div>
    </Panel>
  );
};
