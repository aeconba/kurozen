"use client";

import { PackageSearch, Phone, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { deletePartRequest, matchingListings, setPartRequestHandled } from "@/lib/domain";
import { categoryLabel, formatDateTime, formatPrice } from "@/lib/labels";
import type { PartRequest } from "@/lib/types";
import { formatTrPhone, phoneHref } from "@/lib/validation";
import { Badge } from "../ui/badge";
import { Button, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";

type Filter = "bekleyen" | "tamamlanan" | "tumu";
const filterLabels: Record<Filter, string> = { bekleyen: "Bekleyen", tamamlanan: "Dönüş yapılan", tumu: "Tümü" };

export const AdminPartRequests = () => {
  const db = useDb();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("bekleyen");
  /** Rows toggled on this view stay put until the filter changes, so a mis-click can be undone. */
  const [pinned, setPinned] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<PartRequest | null>(null);

  const items = useMemo(() => {
    if (!db) return null;
    return db.requests.filter((request) => {
      if (filter === "tumu" || pinned.includes(request.id)) return true;
      return filter === "bekleyen" ? !request.handled : request.handled;
    });
  }, [db, filter, pinned]);

  const toggleHandled = (id: string, handled: boolean) => {
    setPinned((current) => (current.includes(id) ? current : [...current, id]));
    mutateDb((current) => setPartRequestHandled(current, id, handled));
  };

  return (
    <>
      <AdminPageHeader
        title="Parça talepleri"
        description="Ziyaretçilerin “Bu parçayı arıyorum” formuyla bıraktığı talepler. Eşleşen yayındaki ilanlar otomatik önerilir."
      />
      <div role="group" aria-label="Filtre" className="flex flex-wrap gap-1">
        {(Object.keys(filterLabels) as Filter[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value);
              setPinned([]);
            }}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              filter === value ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
            )}
          >
            {filterLabels[value]}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {items === null && <LoadingBlock />}
        {items !== null && items.length === 0 && (
          <EmptyState icon={PackageSearch} title={filter === "bekleyen" ? "Bekleyen talep yok" : "Talep yok"}>
            Ziyaretçiler &ldquo;Bu parçayı arıyorum&rdquo; formunu doldurduğunda burada görünür.
          </EmptyState>
        )}
        {db && items !== null && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((request) => {
              const matches = matchingListings(db, request);
              return (
                <li key={request.id} className={cn("rounded-xl border border-line p-5", request.handled && "opacity-70")}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs text-subtle">
                        {formatDateTime(request.createdAt)} · {categoryLabel[request.category]}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold">{request.part}</p>
                      <p className="mt-0.5 text-sm text-muted">
                        {request.maxBudget ? `Bütçe: en fazla ${formatPrice(request.maxBudget)}` : "Bütçe belirtilmedi"}
                      </p>
                      <p className="mt-2 text-sm">
                        {request.name}{" "}
                        <a href={phoneHref(request.phone)} className="ml-1 inline-flex items-center gap-1 tabular-nums text-muted hover:text-fg">
                          <Phone className="size-3.5" aria-hidden />
                          {formatTrPhone(request.phone)}
                        </a>
                      </p>
                      {request.note && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{request.note}</p>}
                      {matches.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                          <Badge tone="ok">Eşleşen ilan</Badge>
                          {matches.map((listing) => (
                            <Link key={listing.id} href={`/yonetim/ilan/?id=${listing.id}`} className="font-medium underline-offset-2 hover:underline">
                              {listing.title} ({formatPrice(listing.price)})
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                        <input
                          type="checkbox"
                          checked={request.handled}
                          onChange={(event) => toggleHandled(request.id, event.target.checked)}
                          className="size-5 accent-[var(--fg)]"
                        />
                        Dönüş yapıldı
                      </label>
                      <IconButton label={`${request.part} talebini sil`} onClick={() => setToDelete(request)} className="text-danger">
                        <Trash2 className="size-4" aria-hidden />
                      </IconButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={toDelete !== null} onClose={() => setToDelete(null)} title="Talebi sil" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {toDelete?.name} adlı kişinin &ldquo;{toDelete?.part}&rdquo; talebi kalıcı olarak silinecek.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setToDelete(null)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (toDelete) mutateDb((current) => deletePartRequest(current, toDelete.id));
              setToDelete(null);
              toast("Talep silindi");
            }}
          >
            Talebi sil
          </Button>
        </div>
      </Dialog>
    </>
  );
};
