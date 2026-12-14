"use client";

import { ChartNoAxesColumn } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { modelKey } from "@/lib/pricing";

type Valuation = { range: { low: number; high: number } | null };

const number = new Intl.NumberFormat("tr-TR");

/**
 * Live site only: a range from what Kurozen paid for systems with the same graphics card in the last year (the
 * server needs five such purchases). The card's model key is worked out here, so the server is asked once per
 * card rather than once per keystroke, and an answer for an earlier card never stays on screen. A hint, never an
 * offer.
 */
export const PreValuation = ({ gpu }: { gpu: string }) => {
  const key = modelKey(gpu);
  const [valuation, setValuation] = useState<{ key: string; range: Valuation["range"] } | null>(null);

  useEffect(() => {
    if (!serverMode || !key) return;
    let live = true;
    const timer = window.setTimeout(() => {
      apiGet<Valuation>("valuation", { gpu: key })
        .then((found) => live && setValuation({ key, range: found.range }))
        .catch(() => live && setValuation(null));
    }, 600);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key]);

  const range = valuation && valuation.key === key ? valuation.range : null;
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
          Son bir yılda aynı ekran kartlı sistemler için ödediğimiz fiyatlara göre. Ön değerleme kesin teklif değildir;
          cihazı görmeden fiyat verilmez.
        </p>
      </div>
    </div>
  );
};
