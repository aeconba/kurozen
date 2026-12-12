"use client";

import { Check, MessageSquareText, PackageSearch, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { apiPost, errorText } from "@/lib/api";
import { mutateDb, useDb } from "@/lib/client-store";
import { setServerNotifications, useServerMeta, type ServerNotification } from "@/lib/server-db";
import { deletePartRequest, fold, matchingListings, setPartRequestHandled } from "@/lib/domain";
import { categoryLabel, formatPrice } from "@/lib/labels";
import type { PartRequest } from "@/lib/types";
import { Button, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock } from "../ui/states";
import { useToast } from "../ui/toast";
import { InboxCard, InboxToolbar, type InboxFilter } from "./admin-inbox";
import { AdminPageHeader } from "./admin-shell";
import { ContactActions } from "./admin-ui";

/** "Part found" SMS for one request–listing pair; shown only with SMS set up and a verified number. */
const NotifyButton = ({ request, listingId, sent }: { request: PartRequest; listingId: string; sent: boolean }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (sent) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
        <Check className="size-3.5" aria-hidden />
        SMS gönderildi
      </span>
    );
  }
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await apiPost<{ notifications: ServerNotification[] }>("admin/request-notify", {
            requestId: request.id,
            listingId,
          });
          setServerNotifications(result.notifications);
          toast("SMS gönderildi");
        } catch (error) {
          toast(errorText(error), "danger");
        } finally {
          setBusy(false);
        }
      }}
    >
      <MessageSquareText className="size-3.5" aria-hidden />
      {busy ? "Gönderiliyor" : "SMS ile haber ver"}
    </Button>
  );
};

export const AdminPartRequests = () => {
  const db = useDb();
  const toast = useToast();
  const [filter, setFilter] = useState<InboxFilter>("bekleyen");
  const [query, setQuery] = useState("");
  /** Rows toggled on this view stay put until the filter changes, so a mis-click can be undone. */
  const [pinned, setPinned] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<PartRequest | null>(null);
  const meta = useServerMeta();
  const sentPairs = useMemo(
    () =>
      new Set(
        (meta?.notifications ?? [])
          .filter((item) => item.purpose === "part-found" && item.status === "sent")
          .map((item) => `${item.record}|${item.detail.replace(/^ilan /, "")}`),
      ),
    [meta],
  );

  const items = useMemo(() => {
    if (!db) return null;
    const text = fold(query.trim());
    const digits = query.replace(/\D/g, "").replace(/^0/, "");
    return db.requests
      .filter((request) => {
        if (
          filter !== "tumu" &&
          !pinned.includes(request.id) &&
          (filter === "bekleyen" ? request.handled : !request.handled)
        )
          return false;
        if (!text) return true;
        return (
          fold(`${request.name} ${request.part} ${request.note}`).includes(text) ||
          (digits.length >= 3 && request.phone.includes(digits))
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db, filter, pinned, query]);

  const counts = {
    bekleyen: db?.requests.filter((request) => !request.handled).length ?? 0,
    tamamlanan: db?.requests.filter((request) => request.handled).length ?? 0,
    tumu: db?.requests.length ?? 0,
  };

  return (
    <>
      <AdminPageHeader
        title="Parça talepleri"
        description="Ziyaretçilerin “Bu parçayı arıyorum” formuyla bıraktığı talepler. Yayındaki uygun ilanlar otomatik eşleştirilir."
      />
      <InboxToolbar
        filter={filter}
        onFilter={(value) => {
          setFilter(value);
          setPinned([]);
        }}
        counts={counts}
        query={query}
        onQuery={setQuery}
        placeholder="Parça, isim ya da telefon ara"
      />

      <div className="mt-4">
        {items === null && <LoadingBlock />}
        {items !== null && items.length === 0 && (
          <EmptyState
            icon={PackageSearch}
            className="bg-canvas"
            title={query ? "Aramaya uyan talep yok" : filter === "bekleyen" ? "Bekleyen talep yok" : "Talep yok"}
          >
            Ziyaretçiler &ldquo;Bu parçayı arıyorum&rdquo; formunu doldurduğunda burada görünür.
          </EmptyState>
        )}
        {db && items !== null && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((request) => {
              const matches = matchingListings(db, request);
              return (
                <li key={request.id}>
                  <InboxCard
                    name={request.name}
                    createdAt={request.createdAt}
                    handled={request.handled}
                    onHandled={(handled) => {
                      setPinned((current) => (current.includes(request.id) ? current : [...current, request.id]));
                      mutateDb((current) => setPartRequestHandled(current, request.id, handled));
                    }}
                    context={
                      <div className="mt-1">
                        <p className="font-display text-base font-bold text-fg">{request.part}</p>
                        <p className="mt-0.5 text-xs text-subtle">
                          {categoryLabel[request.category]} ·{" "}
                          {request.maxBudget
                            ? `Bütçe en fazla ${formatPrice(request.maxBudget)}`
                            : "Bütçe belirtilmedi"}
                        </p>
                      </div>
                    }
                    message={request.note}
                    extra={
                      matches.length > 0 ? (
                        <div className="mt-3 rounded-lg border border-ok/30 bg-ok-soft p-3">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-ok">
                            <Sparkles className="size-3.5" aria-hidden />
                            {matches.length} yayındaki ilan uyuyor
                          </p>
                          <ul className="mt-2 flex flex-col gap-1">
                            {matches.map((listing) => (
                              <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2">
                                <Link
                                  href={`/yonetim/ilan/?id=${listing.id}`}
                                  className="text-sm font-medium text-fg underline-offset-2 hover:underline"
                                >
                                  {listing.title} · {formatPrice(listing.price)}
                                </Link>
                                {meta?.sms && request.phoneVerified && (
                                  <NotifyButton
                                    request={request}
                                    listingId={listing.id}
                                    sent={sentPairs.has(`request:${request.id}|${listing.id}`)}
                                  />
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : undefined
                    }
                    contact={<ContactActions phone={request.phone} name={request.name} verified={request.phoneVerified} />}
                    menu={
                      <IconButton
                        label={`${request.part} talebini sil`}
                        onClick={() => setToDelete(request)}
                        className="size-8 text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconButton>
                    }
                  />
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
