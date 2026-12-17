import { AlertTriangle, Check, ClipboardCheck, Info, Printer } from "lucide-react";
import Link from "next/link";
import { hasReport, resultLabel } from "@/lib/inspection";
import { formatDate } from "@/lib/labels";
import type { InspectionItem, Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";

const resultStyle: Record<InspectionItem["result"], { icon: typeof Check; className: string }> = {
  ok: { icon: Check, className: "border-line text-fg" },
  note: { icon: Info, className: "border-warn/40 bg-warn-soft text-warn" },
  fail: { icon: AlertTriangle, className: "border-danger/40 bg-danger-soft text-danger" },
};

export const ResultBadge = ({ result }: { result: InspectionItem["result"] }) => {
  const { icon: Icon, className } = resultStyle[result];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold", className)}>
      <Icon className="size-3" aria-hidden />
      {resultLabel[result]}
    </span>
  );
};

/** The checks, one row each: what was tested, what was measured, the result. Shared by the listing and the print page. */
export const InspectionItems = ({ items, className }: { items: InspectionItem[]; className?: string }) => (
  <ul className={cn("divide-y divide-line overflow-hidden rounded-xl border border-line", className)}>
    {items.map((item) => (
      <li key={item.id} className="flex items-start justify-between gap-4 bg-canvas px-4 py-3 text-sm">
        <div className="min-w-0">
          <p className="font-semibold">{item.label}</p>
          {item.value && <p className="mt-0.5 tabular-nums text-muted">{item.value}</p>}
          {item.note && <p className="mt-0.5 text-muted">{item.note}</p>}
        </div>
        <ResultBadge result={item.result} />
      </li>
    ))}
  </ul>
);

export const inspectionCounts = (items: InspectionItem[]) => ({
  total: items.length,
  ok: items.filter((item) => item.result === "ok").length,
});

/** Short link to the report for the top of the buy box: "Kontrol Raporu · 8/8 sorunsuz". */
export const ReportChip = ({ listing }: { listing: Listing }) => {
  const report = listing.inspection;
  if (!report || !hasReport(listing)) return null;
  const { total, ok } = inspectionCounts(report.items);
  return (
    <a
      href="#kontrol-raporu"
      className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1 text-xs font-semibold transition-colors duration-150 hover:bg-surface"
    >
      <ClipboardCheck className="size-3.5" aria-hidden />
      Kontrol Raporu
      <span className="font-normal text-muted tabular-nums">
        · {ok}/{total} sorunsuz
      </span>
    </a>
  );
};

/** The listing's Kurozen inspection report, as the admin wrote it. Nothing is shown when there is none. */
export const InspectionReport = ({ listing }: { listing: Listing }) => {
  const report = listing.inspection;
  if (!report || !hasReport(listing)) return null;
  const { total, ok } = inspectionCounts(report.items);
  return (
    <section aria-labelledby="kontrol-raporu">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="kontrol-raporu" className="flex scroll-mt-32 items-center gap-2 font-display text-xl font-bold tracking-tight">
            <ClipboardCheck className="size-5" aria-hidden />
            Kurozen Kontrol Raporu
          </h2>
          <p className="mt-1 text-sm text-muted">
            Kontrol tarihi: {formatDate(report.checkedAt)} · Kontrol eden: {report.checkedBy}
          </p>
        </div>
        <Link
          href={`/ilan/rapor/?id=${listing.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
        >
          <Printer className="size-4" aria-hidden />
          Raporu yazdır
        </Link>
      </div>
      <p className="mt-4 text-sm">
        <strong className="font-semibold tabular-nums">{total}</strong> madde kontrol edildi,{" "}
        <strong className="font-semibold tabular-nums">{ok}</strong> madde sorunsuz.
      </p>
      {report.summary && <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted">{report.summary}</p>}
      <InspectionItems items={report.items} className="mt-4" />
      {report.photos.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold">Test Ekranları</h3>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {report.photos.map((photo, index) => (
              <li key={index} className="overflow-hidden rounded-lg border border-line">
                <PhotoView photo={photo} alt={`Test ekranı ${index + 1}`} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-xs leading-relaxed text-subtle">
        Rapor, kontrol tarihindeki durumu ve yalnızca listelenen testleri gösterir. Teslimde ürünü birlikte tekrar kontrol
        edebiliriz.
      </p>
    </section>
  );
};
