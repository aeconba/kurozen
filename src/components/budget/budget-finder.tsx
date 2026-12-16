"use client";

import { Gauge, PackageSearch, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { budgetPicks, wizardLinkFor, type BudgetKind } from "@/lib/budget";
import { useDb } from "@/lib/client-store";
import { formatPrice } from "@/lib/labels";
import { titleCase } from "@/lib/title-case";
import type { Listing } from "@/lib/types";
import { usePhone } from "@/lib/use-media";
import { parsePrice } from "@/lib/validation";
import { ListingCard, ListingCardSkeleton } from "../listings/listing-card";
import { Button, ButtonLink } from "../ui/button";
import { Checkbox, Field } from "../ui/field";
import { Segmented } from "../ui/segmented";
import { EmptyState } from "../ui/states";
import { inputClass } from "../ui/styles";

const KINDS: BudgetKind[] = ["hepsi", "masaustu", "dizustu"];
const kindLabels: Record<BudgetKind, string> = { hepsi: "Hepsi", masaustu: "Masaüstü", dizustu: "Dizüstü" };
const SHOWN = 12;

const readKind = (value: string | null): BudgetKind => (KINDS.includes(value as BudgetKind) ? (value as BudgetKind) : "hepsi");

const Cards = ({ listings, phone }: { listings: Listing[]; phone: boolean }) => (
  <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
    {listings.map((listing) => {
      const wizard = wizardLinkFor(listing);
      return (
        <li key={listing.id} className="flex flex-col gap-2">
          <ListingCard listing={listing} compact={phone} />
          {wizard && (
            <Link href={wizard} className="inline-flex items-center gap-1.5 self-start text-xs font-semibold underline-offset-4 hover:underline sm:text-sm">
              <Gauge className="size-4" aria-hidden />
              Tahmini FPS&apos;i gör
            </Link>
          )}
        </li>
      );
    })}
  </ul>
);

/** "Bütçeye Göre": complete systems in stock that fit the visitor's budget; the choice lives in the address. */
export const BudgetFinder = () => {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const db = useDb();
  const phone = usePhone();
  const budget = parsePrice(params.get("butce") ?? "") ?? 0;
  const kind = readKind(params.get("tur"));
  const gaming = params.get("oyun") === "1";
  const [draft, setDraft] = useState(budget ? budget.toLocaleString("tr-TR") : "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setDraft(budget ? budget.toLocaleString("tr-TR") : ""), [budget]);

  const go = (next: { budget: number; kind: BudgetKind; gaming: boolean }) => {
    const query = new URLSearchParams();
    if (next.budget) query.set("butce", String(next.budget));
    if (next.kind !== "hepsi") query.set("tur", next.kind);
    if (next.gaming) query.set("oyun", "1");
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parsePrice(draft);
    if (!parsed) {
      setError("Bütçeni rakamla yaz, örneğin 25.000.");
      return;
    }
    setError(null);
    go({ budget: parsed, kind, gaming });
  };

  const picks = db ? budgetPicks(db.listings, { budget, kind, gaming }) : null;
  const request = `/sistem-topla/${budget ? `?butce=${budget}` : ""}`;

  return (
    <div className="flex flex-col gap-10 py-8 sm:py-10">
      <form noValidate onSubmit={submit} className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
          <Field label="Bütçen (₺)" hint="Sistem için ayırdığın en fazla tutar." error={error ?? undefined} className="sm:max-w-xs sm:flex-1">
            {(props) => (
              <input
                {...props}
                inputMode="numeric"
                placeholder="25.000"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => {
                  const parsed = parsePrice(draft);
                  if (parsed) setDraft(parsed.toLocaleString("tr-TR"));
                }}
                className={inputClass(Boolean(error), "font-display text-lg tabular-nums")}
              />
            )}
          </Field>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Tür</span>
            <Segmented label="Tür" options={KINDS} value={kind} text={(value) => kindLabels[value]} onChange={(value) => go({ budget, kind: value, gaming })} />
          </div>
          <Button type="submit" className="sm:ml-auto">
            Sistemleri Göster
          </Button>
        </div>
        <Checkbox checked={gaming} onChange={(checked) => go({ budget, kind, gaming: checked })}>
          Oyun için arıyorum
          <span className="block text-xs text-subtle">Ekran kartı güçlü olanlar öne çıkar.</span>
        </Checkbox>
      </form>

      {!budget ? (
        <p className="text-sm text-muted">Bütçeni yaz; yayındaki hazır sistem ve dizüstü ilanlarından sana uyanları gösterelim.</p>
      ) : !picks ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3" aria-busy="true" aria-label="İlanlar yükleniyor">
          {[0, 1, 2].map((index) => (
            <ListingCardSkeleton key={index} />
          ))}
        </div>
      ) : (
        <>
          <section aria-labelledby="butceye-uyanlar">
            <h2 id="butceye-uyanlar" className="font-display text-2xl font-bold tracking-tight">
              {titleCase("Bütçene uyanlar")}
              <span className="ml-2 align-middle text-base font-semibold text-muted tabular-nums">{picks.fits.length}</span>
            </h2>
            <p className="mt-1 text-sm text-muted">
              {formatPrice(budget)} ve altı{gaming ? ", ekran kartına göre sıralı" : ", bütçeni en iyi kullananlar önce"}.
            </p>
            <div className="mt-5">
              {picks.fits.length > 0 ? (
                <Cards listings={picks.fits.slice(0, SHOWN)} phone={phone} />
              ) : (
                <EmptyState
                  icon={PackageSearch}
                  title="Bu bütçeye uyan sistem şu an yayında yok"
                  action={
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <ButtonLink href={request}>Bu Bütçeyle Sistem Toplayalım</ButtonLink>
                      <ButtonLink href="/pc-toplama/" variant="secondary">
                        PC Sihirbazı
                      </ButtonLink>
                    </div>
                  }
                >
                  Bütçeni yaz, eldeki parçalarla sana uygun bir sistem önerelim.
                </EmptyState>
              )}
              {picks.fits.length > SHOWN && (
                <p className="mt-4 text-sm text-muted">
                  İlk {SHOWN} sistem gösteriliyor.{" "}
                  <Link href="/ilanlar/?kategori=hazir-sistem" className="font-semibold text-fg underline underline-offset-4">
                    Tüm ilanlara bak
                  </Link>
                </p>
              )}
            </div>
          </section>

          {picks.stretch.length > 0 && (
            <section aria-labelledby="biraz-ustunde">
              <h2 id="biraz-ustunde" className="font-display text-2xl font-bold tracking-tight">
                {titleCase("Biraz üstünde")}
              </h2>
              <p className="mt-1 text-sm text-muted">Bütçeni en fazla %15 aşanlar; pazarlık ya da takasla yaklaşabilir.</p>
              <div className="mt-5">
                <Cards listings={picks.stretch} phone={phone} />
              </div>
            </section>
          )}

          {picks.fits.length > 0 && (
            <div className="flex flex-col items-start gap-4 rounded-2xl border border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-start gap-3">
                <Wrench className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <p className="font-semibold">{titleCase("Aradığını bulamadın mı?")}</p>
                  <p className="mt-1 text-sm text-muted">Bütçeni ve kullanımını yaz, eldeki parçalarla sana özel bir sistem toplayalım.</p>
                </div>
              </div>
              <ButtonLink href={request} variant="secondary" className="shrink-0">
                Bana Sistem Topla
              </ButtonLink>
            </div>
          )}
        </>
      )}
    </div>
  );
};
