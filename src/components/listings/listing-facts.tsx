import { ChevronRight, ClipboardCheck, Package, ReceiptText, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { hasReport } from "@/lib/inspection";
import { inspectionCounts } from "./inspection-report";
import { conditionLabel } from "@/lib/labels";
import type { Listing, ListingCondition } from "@/lib/types";
import { cn } from "../ui/cn";

const conditionLevel: Record<ListingCondition, number> = { "cok-iyi": 3, iyi: 2, orta: 1 };

const Tile = ({ icon: Icon, label, children, className }: { icon: LucideIcon; label: string; children: ReactNode; className?: string }) => (
  <div className={cn("flex h-full min-w-0 items-center gap-2.5 rounded-xl border border-line bg-surface p-2 pr-3", className)}>
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-inverse text-inverse-fg">
      <Icon className="size-4" strokeWidth={2} aria-hidden />
    </span>
    <span className="min-w-0">
      <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{label}</span>
      <span className="block whitespace-nowrap text-sm font-semibold leading-snug">{children}</span>
    </span>
  </div>
);

/** Condition, box, invoice, warranty and the inspection report as small tiles under the listing title. */
export const ListingFacts = ({ listing }: { listing: Listing }) => {
  const level = conditionLevel[listing.condition];
  const report = listing.inspection && hasReport(listing) ? inspectionCounts(listing.inspection.items) : null;
  return (
    <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]" aria-label="Ürün bilgisi">
      <li>
        <Tile icon={Sparkles} label="Kondisyon">
          {conditionLabel[listing.condition]}
          <span className="mt-1 flex gap-0.5" aria-hidden>
            {[1, 2, 3].map((step) => (
              <span key={step} className={cn("h-1 w-3 rounded-full", step <= level ? "bg-fg" : "bg-line-strong")} />
            ))}
          </span>
        </Tile>
      </li>
      {listing.hasBox && (
        <li>
          <Tile icon={Package} label="Kutu">
            Kutulu
          </Tile>
        </li>
      )}
      {listing.hasInvoice && (
        <li>
          <Tile icon={ReceiptText} label="Fatura">
            Faturalı
          </Tile>
        </li>
      )}
      {listing.warranty && (
        <li>
          <Tile icon={ShieldCheck} label="Garanti">
            Üretici
          </Tile>
        </li>
      )}
      {report && (
        <li>
          <a href="#kontrol-raporu" aria-label={`Kontrol raporu: ${report.total} kontrolün ${report.ok} tanesi sorunsuz`} className="group block h-full rounded-xl focus-visible:outline-offset-2">
            <Tile icon={ClipboardCheck} label="Rapor" className="transition-colors duration-150 group-hover:border-line-strong">
              <span className="flex items-center gap-1 tabular-nums">
                {report.ok}/{report.total} sorunsuz
                <ChevronRight className="size-3.5 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Tile>
          </a>
        </li>
      )}
    </ul>
  );
};
