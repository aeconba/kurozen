"use client";

import { ChartNoAxesColumn } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, serverMode } from "@/lib/api";

type Valuation = { range: { low: number; high: number; count: number } | null; basis: "gpu" | "gpu+cpu" | null };

const number = new Intl.NumberFormat("tr-TR");

/**
 * Live site only: a range from what Kurozen paid for systems with the same graphics card in the last year. Shown
 * only from three such purchases; it is a hint, never an offer.
 */
export const PreValuation = ({ gpu, cpu }: { gpu: string; cpu: string }) => {
  const [valuation, setValuation] = useState<Valuation | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    if (gpu.trim().length < 3) {
      setValuation(null);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      apiGet<Valuation>("valuation", { gpu, cpu })
        .then((found) => live && setValuation(found))
        .catch(() => live && setValuation(null));
    }, 600);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [gpu, cpu]);

  const range = valuation?.range;
  if (!range) return null;
  return (
    <div data-testid="on-degerleme" role="status" className="flex gap-3 rounded-xl border border-line bg-surface p-4">
      <ChartNoAxesColumn className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="text-sm">
        <p className="font-semibold">Ön değerleme</p>
        <p className="mt-1 font-display text-xl font-bold tabular-nums">
          {number.format(range.low)} – {number.format(range.high)} ₺
        </p>
        <p className="mt-1.5 leading-relaxed text-muted">
          Son bir yılda {valuation.basis === "gpu+cpu" ? "aynı ekran kartı ve işlemcili" : "aynı ekran kartlı"} {range.count}{" "}
          sistem için ödediğimiz fiyatlara göre. Ön değerleme kesin teklif değildir; fiyat, cihazın durumu ve
          fotoğraflar incelendikten sonra verilir.
        </p>
      </div>
    </div>
  );
};
