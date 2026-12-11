"use client";

import { ChevronRight, Inbox, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { setMarketingConsent, signOut, useDb, useMarketingConsents, type Session } from "@/lib/client-store";
import { offersOf } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/labels";
import { maskPhone } from "@/lib/validation";
import { expectedPriceText } from "../offers/offer-summary";
import { MyPartRequests } from "../requests/my-part-requests";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { Checkbox } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";

export const AccountDashboard = ({ session }: { session: Session }) => {
  const db = useDb();
  const router = useRouter();
  const toast = useToast();
  const consents = useMarketingConsents();
  const offers = useMemo(() => (db ? offersOf(db, session.phone) : null), [db, session.phone]);
  const waiting = offers?.filter((offer) => offer.status === "bilgi-bekleniyor") ?? [];
  const consent = consents?.[session.phone];

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-4 rounded-xl border border-line p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-subtle">Giriş yapılan numara</p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{maskPhone(session.phone)}</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            signOut();
            router.push("/");
          }}
        >
          <LogOut className="size-4" aria-hidden />
          Çıkış yap
        </Button>
      </div>

      {waiting.length > 0 && (
        <Notice tone="warn" title={`${waiting.length} teklifin için senden bilgi bekleniyor`}>
          <ul className="mt-1 flex flex-col gap-1">
            {waiting.map((offer) => (
              <li key={offer.id}>
                <Link href={`/hesabim/teklif/?id=${offer.id}`} className="font-semibold underline underline-offset-2">
                  {offer.number} · {offer.fields.title}
                </Link>
              </li>
            ))}
          </ul>
        </Notice>
      )}

      <section aria-labelledby="tekliflerim">
        <div className="flex items-end justify-between gap-4">
          <h2 id="tekliflerim" className="font-display text-2xl font-bold">
            Tekliflerim
          </h2>
          <ButtonLink href="/teklif-olustur/" size="sm">
            <Plus className="size-4" aria-hidden />
            Yeni teklif
          </ButtonLink>
        </div>

        <div className="mt-6">
          {offers === null && <LoadingBlock label="Teklifler yükleniyor" />}
          {offers !== null && offers.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="Henüz teklif göndermedin"
              action={<ButtonLink href="/teklif-olustur/">İlk teklifini oluştur</ButtonLink>}
            >
              Sistemini satmak istiyorsan bilgilerini ve fotoğraflarını gönder; durumunu buradan takip edersin.
            </EmptyState>
          )}
          {offers !== null && offers.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {offers.map((offer) => (
                <li key={offer.id}>
                  <Link
                    href={`/hesabim/teklif/?id=${offer.id}`}
                    className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-xs text-subtle">
                        <span className="font-display font-semibold tabular-nums text-muted">{offer.number}</span>
                        <span aria-hidden>·</span>
                        {formatDate(offer.createdAt)}
                        {offer.isSample && <SampleBadge />}
                      </p>
                      <p className="mt-1 line-clamp-2 font-display font-bold sm:truncate">{offer.fields.title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:hidden">
                        <OfferStatusBadge status={offer.status} />
                        <span className="text-sm tabular-nums text-muted">{expectedPriceText(offer.fields)}</span>
                      </div>
                      <p className="mt-1 text-xs text-subtle sm:mt-0.5">Son güncelleme: {formatDateTime(offer.updatedAt)}</p>
                    </div>
                    <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
                      <OfferStatusBadge status={offer.status} />
                      <span className="text-sm tabular-nums text-muted">{expectedPriceText(offer.fields)}</span>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <MyPartRequests phone={session.phone} />

      <section aria-labelledby="izinler">
        <h2 id="izinler" className="font-display text-2xl font-bold">
          İzinler
        </h2>
        <div className="mt-6 rounded-xl border border-line p-5">
          <Checkbox
            checked={Boolean(consent?.granted)}
            onChange={(granted) => {
              setMarketingConsent(session.phone, granted);
              toast(granted ? "Ticari ileti izni verildi" : "Ticari ileti izni geri alındı");
            }}
          >
            Kampanya ve duyurulardan SMS ile haberdar olmak istiyorum.{" "}
            <Link href="/yasal/ticari-ileti/" className="underline underline-offset-2">
              Ticari ileti izni
            </Link>
          </Checkbox>
          <p className="mt-3 pl-8 text-xs text-subtle">
            İsteğe bağlıdır ve istediğin zaman buradan geri alabilirsin.
            {consent && ` Son değişiklik: ${formatDateTime(consent.updatedAt)}.`}
          </p>
        </div>
      </section>
    </div>
  );
};
