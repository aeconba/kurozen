"use client";

import { PackageSearch, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { deletePartRequest, matchingListings, partRequestsOf } from "@/lib/domain";
import { ApiError, apiPost, errorText, serverMode } from "@/lib/api";
import { forgetRequest, readMyRecords } from "@/lib/my-records";
import { updateServerDb } from "@/lib/server-db";
import { categoryLabel, formatDate, formatPrice } from "@/lib/labels";
import type { PartRequest } from "@/lib/types";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { EmptyState } from "../ui/states";
import { useToast } from "../ui/toast";
import { useSession } from "@/lib/client-store";
import { useAccountsEnabled } from "@/lib/server-config";

/** The signed-in visitor's own "Bu parçayı arıyorum" requests, with matching listings and a way to withdraw. */
export const MyPartRequests = ({ phone }: { phone: string }) => {
  const db = useDb();
  const toast = useToast();
  const [toWithdraw, setToWithdraw] = useState<PartRequest | null>(null);
  const requests = useMemo(() => (db ? (serverMode ? db.requests : partRequestsOf(db, phone)) : null), [db, phone]);

  const accounts = useAccountsEnabled();
  const { session } = useSession();
  const account = accounts && session !== null;
  const withdraw = async (request: PartRequest) => {
    if (!serverMode) {
      mutateDb((current) => deletePartRequest(current, request.id));
      toast("Talep geri çekildi");
      return;
    }
    const key = readMyRecords().requests.find((item) => item.request.id === request.id)?.key;
    try {
      // A request the server no longer has (already removed) is simply forgotten here.
      // Signed in to an account, the server checks the record's owner, so no key is needed.
      if (key || account) await apiPost("requests/withdraw", { id: request.id, key: key ?? "" }).catch((error) => {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      });
      forgetRequest(request.id);
      updateServerDb((current) => deletePartRequest(current, request.id));
      toast("Talep geri çekildi");
    } catch (error) {
      toast(errorText(error), "danger");
    }
  };

  if (!db || !requests) return null;

  return (
    <section id="parca-taleplerim" aria-labelledby="taleplerim" className="scroll-mt-32">
      <div className="flex items-end justify-between gap-4">
        <h2 id="taleplerim" className="font-display text-2xl font-bold">
          Parça Taleplerim
        </h2>
        <ButtonLink href="/parca-talebi/" size="sm" variant="secondary">
          <Plus className="size-4" aria-hidden />
          Yeni talep
        </ButtonLink>
      </div>
      <div className="mt-6">
        {requests.length === 0 ? (
          <EmptyState icon={PackageSearch} title="Parça talebin yok">
            Aradığın parça ilanlarda yoksa talep bırak; elimize geçtiğinde sana haber verelim.
          </EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
            {requests.map((request) => {
              const matches = matchingListings(db, request);
              return (
                <li key={request.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-subtle">
                      {categoryLabel[request.category]} · {formatDate(request.createdAt)}
                    </p>
                    <p className="mt-1 font-display font-bold">{request.part}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {request.maxBudget ? `En fazla ${formatPrice(request.maxBudget)}` : "Bütçe belirtilmedi"}
                    </p>
                    {matches.length > 0 && (
                      <p className="mt-2 text-sm">
                        Şu an yayında olan benzer ilan:{" "}
                        {matches.slice(0, 2).map((listing, index) => (
                          <span key={listing.id}>
                            {index > 0 && ", "}
                            <Link href={`/ilan/?id=${listing.id}`} className="font-semibold underline underline-offset-2">
                              {listing.title}
                            </Link>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!serverMode && (
                      <Badge tone={request.handled ? "ok" : "outline"}>{request.handled ? "Dönüş yapıldı" : "Bekliyor"}</Badge>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => setToWithdraw(request)}>
                      Geri çek
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Dialog open={toWithdraw !== null} onClose={() => setToWithdraw(null)} title="Talebi geri çek" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          &ldquo;{toWithdraw?.part}&rdquo; talebin silinecek ve artık senin için bu parçaya bakmayacağız.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setToWithdraw(null)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (toWithdraw) void withdraw(toWithdraw);
              setToWithdraw(null);
            }}
          >
            Talebi geri çek
          </Button>
        </div>
      </Dialog>
    </section>
  );
};
