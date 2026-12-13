"use client";

import { Cpu, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useDb } from "@/lib/client-store";
import { buildsOf } from "@/lib/domain";
import { serverMode } from "@/lib/api";
import { buildUsageLabels, formatDate, formatPrice } from "@/lib/labels";
import { Badge } from "../ui/badge";
import { ButtonLink } from "../ui/button";

/** Hesabım → "Bana sistem topla" requests, each opening its own page with the proposal. Hidden while there are none. */
export const MyBuilds = ({ phone }: { phone: string }) => {
  const db = useDb();
  const builds = useMemo(
    () => (db ? (serverMode ? [...db.builds].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : buildsOf(db, phone)) : null),
    [db, phone],
  );
  if (!builds || builds.length === 0) return null;

  return (
    <section id="sistem-taleplerim" aria-labelledby="sistem-taleplerim-baslik" className="scroll-mt-32">
      <div className="flex items-end justify-between gap-4">
        <h2 id="sistem-taleplerim-baslik" className="font-display text-2xl font-bold">
          Sistem taleplerim
        </h2>
        <ButtonLink href="/sistem-topla/" size="sm" variant="secondary">
          <Plus className="size-4" aria-hidden />
          Yeni talep
        </ButtonLink>
      </div>
      <ul className="mt-6 flex flex-col divide-y divide-line rounded-xl border border-line">
        {builds.map((build) => (
          <li key={build.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 gap-3">
              <Cpu className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                <Link
                  href={`/hesabim/sistem/?id=${encodeURIComponent(build.id)}`}
                  className="font-display font-bold tabular-nums underline-offset-4 hover:underline"
                >
                  {formatPrice(build.budget)} · {buildUsageLabels[build.usage]}
                </Link>
                <p className="mt-0.5 text-xs text-subtle">Gönderildi: {formatDate(build.createdAt)}</p>
              </div>
            </div>
            <div className="pl-7 sm:pl-0">
              {build.proposal ? (
                <Badge tone="ok">Önerimiz hazır</Badge>
              ) : (
                <p className="text-sm text-muted">Önerimizi hazırlıyoruz.</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
