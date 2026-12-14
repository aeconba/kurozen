"use client";

import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { useId } from "react";
import { compatibility, type CompatPart, type CompatStatus } from "@/lib/compatibility";
import { cn } from "../ui/cn";

const STATUS: Record<CompatStatus, { label: string; icon: typeof CircleCheck; tone: string }> = {
  ok: { label: "Uyumlu", icon: CircleCheck, tone: "text-ok" },
  problem: { label: "Uyumsuz", icon: CircleX, tone: "text-danger" },
  unknown: { label: "Kontrol edilemedi", icon: CircleHelp, tone: "text-subtle" },
};

/**
 * "Do these parts fit together?" for a build proposal: socket, memory type, power, case size, cooler. Nothing is
 * shown when no two of the parts can be checked against each other.
 */
export const CompatibilityPanel = ({ parts, className }: { parts: CompatPart[]; className?: string }) => {
  const id = useId();
  const checks = compatibility(parts);
  if (checks.length === 0) return null;
  const problems = checks.filter((check) => check.status === "problem").length;
  const unknown = checks.some((check) => check.status === "unknown");
  const summary = problems > 0 ? `${problems} uyumsuzluk var` : unknown ? "Bazı kontroller yapılamadı" : "Parçalar birbirine uyuyor";

  return (
    <section aria-labelledby={`${id}-title`} className={cn("rounded-xl border border-line p-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${id}-title`} className="font-display font-bold">
          Uyumluluk
        </h3>
        <p className={cn("text-sm font-semibold", problems > 0 ? "text-danger" : unknown ? "text-muted" : "text-ok")}>{summary}</p>
      </div>
      <ul className="mt-3 flex flex-col divide-y divide-line">
        {checks.map((check) => {
          const status = STATUS[check.status];
          const Icon = status.icon;
          return (
            <li key={check.key} className="flex gap-3 py-2.5 text-sm">
              <Icon className={cn("mt-0.5 size-4 shrink-0", status.tone)} aria-hidden />
              <div className="min-w-0">
                <p className="break-words font-medium">{check.label}</p>
                <p className="text-muted">
                  <span className={cn("font-semibold", status.tone)}>{status.label}.</span> {check.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-subtle">İlan bilgilerine göre kontrol edildi; parçalar birlikte denendiğinde kesinleşir.</p>
    </section>
  );
};
