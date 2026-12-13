"use client";

import { CalendarClock } from "lucide-react";
import { useId, useState } from "react";
import { mutateDb } from "@/lib/client-store";
import { confirmVisit, proposeVisit } from "@/lib/domain";
import type { Interest } from "@/lib/types";
import { addDays, formatVisit, formatVisitDay, istanbulToday, VISIT_SLOT_LABELS, VISIT_SLOTS, type VisitSlot, type VisitTime } from "@/lib/visits";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { inputClass } from "../ui/styles";

/** How far ahead the admin may propose a time. Not limited to the meeting setting: they may agree on any day. */
const PROPOSE_DAYS = 14;

const nextDays = () => {
  const today = istanbulToday(new Date());
  return Array.from({ length: PROPOSE_DAYS }, (_, index) => addDays(today, index + 1));
};

/** "Başka zaman öner": any day in the next two weeks and any slot; the admin may also confirm it at once. */
const ProposeForm = ({ initial, onPropose, onConfirm, onCancel }: {
  initial?: VisitTime;
  onPropose: (time: VisitTime) => void;
  onConfirm: (time: VisitTime) => void;
  onCancel: () => void;
}) => {
  const days = nextDays();
  const [date, setDate] = useState(initial && days.includes(initial.date) ? initial.date : (days[0] ?? ""));
  const [slot, setSlot] = useState<VisitSlot>(initial?.slot ?? "aksam");
  const id = useId();
  const time = { date, slot };
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-lg bg-surface p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted" htmlFor={`${id}-day`}>
          Gün
          <select id={`${id}-day`} value={date} onChange={(event) => setDate(event.target.value)} className={inputClass(false, "h-11 py-0 text-sm")}>
            {days.map((day) => (
              <option key={day} value={day}>
                {formatVisitDay(day)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted" htmlFor={`${id}-slot`}>
          Saat aralığı
          <select
            id={`${id}-slot`}
            value={slot}
            onChange={(event) => setSlot(VISIT_SLOTS.find((item) => item === event.target.value) ?? "aksam")}
            className={inputClass(false, "h-11 py-0 text-sm")}
          >
            {VISIT_SLOTS.map((item) => (
              <option key={item} value={item}>
                {VISIT_SLOT_LABELS[item]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onPropose(time)}>
          Zamanı öner
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onConfirm(time)}>
          Bu zamanı onayla
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Vazgeç
        </Button>
      </div>
    </div>
  );
};

/** Yönetim → İlgi bildirimleri: the visitor's picked times, and the admin's decision. */
export const AdminVisit = ({ interest }: { interest: Interest }) => {
  const [editing, setEditing] = useState(false);
  const visit = interest.visit;
  const now = () => new Date().toISOString();
  const confirm = (time: VisitTime) => {
    mutateDb((db) => confirmVisit(db, interest.id, time, now()));
    setEditing(false);
  };
  const propose = (time: VisitTime) => {
    mutateDb((db) => proposeVisit(db, interest.id, time, now()));
    setEditing(false);
  };
  const options = visit?.options ?? [];
  const confirmed = visit?.status === "onaylandi" && visit.time;
  const proposed = visit?.status === "onerildi" && visit.time;

  return (
    <div className="mt-3 rounded-lg border border-line p-3">
      <p className="flex items-center gap-2 text-xs font-semibold text-muted">
        <CalendarClock className="size-3.5" aria-hidden />
        Görme zamanı
      </p>
      {confirmed && visit.time ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="ok">Onaylandı: {formatVisit(visit.time)}</Badge>
          {!editing && (
            <button type="button" className="text-xs font-semibold underline underline-offset-2" onClick={() => setEditing(true)}>
              Değiştir
            </button>
          )}
        </p>
      ) : (
        <>
          {proposed && visit.time && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="warn">Önerildi: {formatVisit(visit.time)}</Badge>
              <span className="text-xs text-subtle">Ziyaretçinin dönüşü bekleniyor</span>
            </p>
          )}
          {options.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1.5">
              {options.map((option) => (
                <li key={`${option.date}-${option.slot}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{formatVisit(option)}</span>
                  <Button size="sm" variant="secondary" onClick={() => confirm(option)} aria-label={`Onayla: ${formatVisit(option)}`}>
                    Onayla
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            !proposed && <p className="mt-2 text-sm text-muted">Ziyaretçi zaman seçmedi.</p>
          )}
          {!editing && (
            <Button size="sm" variant="ghost" className="mt-2 -ml-2" onClick={() => setEditing(true)}>
              {options.length > 0 || proposed ? "Başka zaman öner" : "Zaman öner"}
            </Button>
          )}
        </>
      )}
      {editing && (
        <ProposeForm initial={visit?.time} onPropose={propose} onConfirm={confirm} onCancel={() => setEditing(false)} />
      )}
    </div>
  );
};
