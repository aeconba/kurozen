/**
 * Coming to see a listing: the owner chooses in Ayarlar → Buluşma which weekdays and which parts of the day are
 * offered; the interest form then shows those days among the next week. Days are Istanbul days, the same as the
 * server's check (server/api/lib/visits.php). No clock hours are named: the owner has not given any.
 */

export type VisitSlot = "sabah" | "ogle" | "aksam";

export const VISIT_SLOTS: VisitSlot[] = ["sabah", "ogle", "aksam"];
export const VISIT_SLOT_LABELS: Record<VisitSlot, string> = { sabah: "Sabah", ogle: "Öğle", aksam: "Akşam" };

/** `days`: ISO weekdays, 1 = Pazartesi … 7 = Pazar. `place` is the owner's own text, may be empty. */
export type MeetingSettings = { days: number[]; slots: VisitSlot[]; place: string };

/** `date` is YYYY-MM-DD, an Istanbul day. */
export type VisitTime = { date: string; slot: VisitSlot };

export type Visit = {
  options: VisitTime[];
  status: "bekliyor" | "onerildi" | "onaylandi";
  time?: VisitTime;
  changedAt?: string;
};

/** A meeting setting from the server, checked again; anything unexpected counts as visits off. */
export const readMeeting = (raw: unknown): MeetingSettings | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const { days, slots, place } = raw as Record<string, unknown>;
  if (!Array.isArray(days) || !Array.isArray(slots)) return null;
  const cleanDays = days.filter((day): day is number => Number.isInteger(day) && day >= 1 && day <= 7);
  const cleanSlots = VISIT_SLOTS.filter((slot) => slots.includes(slot));
  if (cleanDays.length === 0 || cleanSlots.length === 0) return null;
  return { days: cleanDays, slots: cleanSlots, place: typeof place === "string" ? place.slice(0, 200) : "" };
};

export const MAX_VISIT_OPTIONS = 3;
export const VISIT_WINDOW_DAYS = 7;

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

/** Today's date in Istanbul as YYYY-MM-DD. */
export const istanbulToday = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now);

/** The day `offset` days after an YYYY-MM-DD date. */
export const addDays = (date: string, offset: number) => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
};

/** ISO weekday (1 = Monday) of an YYYY-MM-DD date. */
export const isoWeekday = (date: string) => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** The dates on offer: the allowed weekdays among the next 7 days, starting tomorrow (today's slots may be over). */
export const visitDays = (meeting: MeetingSettings, now: Date): string[] => {
  const today = istanbulToday(now);
  const days: string[] = [];
  for (let offset = 1; offset <= VISIT_WINDOW_DAYS; offset++) {
    const date = addDays(today, offset);
    if (meeting.days.includes(isoWeekday(date))) days.push(date);
  }
  return days;
};

/** "19 Aralık Cumartesi" */
export const formatVisitDay = (date: string) => {
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${WEEKDAYS[isoWeekday(date) - 1]}`;
};

/** "19 Aralık Cumartesi · Akşam" — the same text the server puts in messages (format_visit). */
export const formatVisit = (time: VisitTime) => `${formatVisitDay(time.date)} · ${VISIT_SLOT_LABELS[time.slot]}`;

export const sameVisit = (a: VisitTime | undefined, b: VisitTime | undefined) => a?.date === b?.date && a?.slot === b?.slot;
