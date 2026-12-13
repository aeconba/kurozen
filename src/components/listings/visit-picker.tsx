"use client";

import { useMemo } from "react";
import {
  formatVisit,
  formatVisitDay,
  MAX_VISIT_OPTIONS,
  sameVisit,
  VISIT_SLOT_LABELS,
  visitDays,
  type MeetingSettings,
  type VisitTime,
} from "@/lib/visits";
import { cn } from "../ui/cn";

/**
 * Days × parts of the day the owner offers, as a grid of checkboxes. Up to three picks; the admin then confirms one
 * or suggests another time. No clock hours: the owner has not given any.
 */
export const VisitPicker = ({
  meeting,
  value,
  onChange,
  error,
}: {
  meeting: MeetingSettings;
  value: VisitTime[];
  onChange: (value: VisitTime[]) => void;
  error?: string;
}) => {
  const days = useMemo(() => visitDays(meeting, new Date()), [meeting]);
  const full = value.length >= MAX_VISIT_OPTIONS;

  const toggle = (time: VisitTime, on: boolean) =>
    onChange(on ? [...value, time] : value.filter((item) => !sameVisit(item, time)));

  if (days.length === 0) {
    return <p className="text-sm text-muted">Önümüzdeki günlerde görme zamanı yok. Mesaj kısmına uygun olduğun zamanı yazabilirsin.</p>;
  }

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? "gorme-zamani-hata" : "gorme-zamani-ipucu"}>
      <legend className="text-sm font-semibold text-fg">Sana uyan zamanlar</legend>
      <p id="gorme-zamani-ipucu" className="text-[13px] text-subtle">
        En fazla {MAX_VISIT_OPTIONS} seçenek işaretleyebilirsin. Onaylayınca haber vereceğiz.
      </p>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface">
            <tr>
              <td className="px-3 py-2" />
              {meeting.slots.map((slot) => (
                <th key={slot} scope="col" className="px-2 py-2 text-center text-xs font-semibold text-muted">
                  {VISIT_SLOT_LABELS[slot]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((date) => (
              <tr key={date} className="border-t border-line">
                <th scope="row" className="px-3 py-2 text-left font-medium text-fg">
                  {formatVisitDay(date)}
                </th>
                {meeting.slots.map((slot) => {
                  const time = { date, slot };
                  const checked = value.some((item) => sameVisit(item, time));
                  return (
                    <td key={slot} className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && full}
                        onChange={(event) => toggle(time, event.target.checked)}
                        aria-label={formatVisit(time)}
                        className={cn("size-5 cursor-pointer accent-[var(--fg)]", !checked && full && "cursor-not-allowed opacity-40")}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p id="gorme-zamani-hata" className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
      {meeting.place && <p className="text-[13px] text-muted">Buluşma yeri: {meeting.place}</p>}
    </fieldset>
  );
};
