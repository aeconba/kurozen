"use client";

import { Cpu, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { BUILD_PROPOSAL_LISTINGS, BUILD_PROPOSAL_MAX, deleteBuildRequest, fold, setBuildHandled, setBuildProposal } from "@/lib/domain";
import { buildUsageLabels, formatDateTime, formatPrice } from "@/lib/labels";
import type { BuildRequest, Listing } from "@/lib/types";
import { CompatibilityPanel } from "../builds/compatibility-panel";
import { Badge } from "../ui/badge";
import { Button, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { InboxCard, InboxToolbar, type InboxFilter } from "./admin-inbox";
import { AdminPageHeader } from "./admin-shell";
import { ContactActions } from "./admin-ui";
import { WizardParts } from "../builds/wizard-parts";

const listingLabel = (listing: Listing) => `${listing.title} · ${formatPrice(listing.price)}`;

/** The proposal: a short text and up to six listings on sale (or ones already picked). */
const ProposalEditor = ({ build, listings, onDone }: { build: BuildRequest; listings: Listing[]; onDone: () => void }) => {
  const toast = useToast();
  const id = useId();
  const [text, setText] = useState(build.proposal?.text ?? "");
  const [picked, setPicked] = useState<string[]>(build.proposal?.listingIds ?? []);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const full = picked.length >= BUILD_PROPOSAL_LISTINGS;

  const options = useMemo(() => {
    const words = fold(query.trim());
    return listings
      .filter((listing) => picked.includes(listing.id) || listing.status === "yayinda" || listing.status === "rezerve")
      .filter((listing) => !words || fold(listing.title).includes(words))
      .sort((a, b) => Number(picked.includes(b.id)) - Number(picked.includes(a.id)) || b.createdAt.localeCompare(a.createdAt));
  }, [listings, picked, query]);

  const send = () => {
    if (!text.trim()) {
      setError("Öneri metnini yaz.");
      return;
    }
    mutateDb((current) => setBuildProposal(current, build.id, { text, listingIds: picked }, new Date().toISOString()));
    toast("Öneri gönderildi");
    onDone();
  };

  return (
    <div className="mt-3 flex flex-col gap-4 rounded-lg bg-surface p-3 sm:p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-text`} className="text-xs font-semibold text-muted">
          Öneri metni
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          maxLength={BUILD_PROPOSAL_MAX}
          rows={5}
          onChange={(event) => {
            setText(event.target.value);
            setError("");
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-count${error ? ` ${id}-error` : ""}`}
          className={inputClass(Boolean(error), "text-sm")}
        />
        <div className="flex justify-between gap-3 text-xs">
          {error ? (
            <p id={`${id}-error`} className="font-medium text-danger">
              {error}
            </p>
          ) : (
            <span />
          )}
          <span id={`${id}-count`} className="tabular-nums text-subtle">
            {text.length}/{BUILD_PROPOSAL_MAX}
          </span>
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-semibold text-muted">
          Önerilen ilanlar ({picked.length}/{BUILD_PROPOSAL_LISTINGS})
        </legend>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="İlan ara"
            placeholder="İlan ara"
            className={inputClass(false, "h-10 py-0 pl-9 text-sm")}
          />
        </div>
        {options.length === 0 ? (
          <p className="text-sm text-subtle">Uyan yayında ilan yok.</p>
        ) : (
          <ul className="flex max-h-64 flex-col divide-y divide-line overflow-y-auto rounded-md border border-line bg-canvas">
            {options.map((listing) => {
              const checked = picked.includes(listing.id);
              return (
                <li key={listing.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && full}
                      aria-label={listingLabel(listing)}
                      onChange={(event) =>
                        setPicked((current) => (event.target.checked ? [...current, listing.id] : current.filter((item) => item !== listing.id)))
                      }
                      className="size-4 shrink-0 accent-[var(--fg)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{listing.title}</span>
                    {listing.status === "rezerve" && <Badge tone="warn">Rezerve</Badge>}
                    {listing.status === "satildi" && <Badge tone="neutral">Satıldı</Badge>}
                    <span className="shrink-0 font-semibold tabular-nums">{formatPrice(listing.price)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <CompatibilityPanel parts={picked.flatMap((pickedId) => listings.filter((listing) => listing.id === pickedId))} className="bg-canvas" />

      <p className="text-xs leading-relaxed text-subtle">
        Öneri müşterinin talep sayfasında görünür. SMS ya da e-posta bildirimi açıksa ve müşteri buna izin verdiyse haber gider.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={send}>
          Öneriyi gönder
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Vazgeç
        </Button>
      </div>
    </div>
  );
};

const ProposalPanel = ({ build, listings }: { build: BuildRequest; listings: Listing[] }) => {
  const [editing, setEditing] = useState(false);
  const proposal = build.proposal;
  if (editing) return <ProposalEditor build={build} listings={listings} onDone={() => setEditing(false)} />;
  if (!proposal) {
    return (
      <div className="mt-3">
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
          Öneri yaz
        </Button>
      </div>
    );
  }
  const picked = proposal.listingIds.flatMap((listingId) => listings.filter((listing) => listing.id === listingId));
  return (
    <div className="mt-3 rounded-lg border border-ok/30 bg-ok-soft p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ok">Öneri gönderildi · {formatDateTime(proposal.at)}</p>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Öneriyi düzenle
        </Button>
      </div>
      <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm leading-relaxed">{proposal.text}</p>
      {picked.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {picked.map((listing) => (
            <li key={listing.id}>
              <Link href={`/yonetim/ilan/?id=${listing.id}`} className="text-sm font-medium underline-offset-2 hover:underline">
                {listingLabel(listing)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Yönetim → Sistem talepleri: "Bana sistem topla" requests and the admin's proposal for each. */
export const AdminBuilds = () => {
  const db = useDb();
  const toast = useToast();
  const [filter, setFilter] = useState<InboxFilter>("bekleyen");
  const [query, setQuery] = useState("");
  /** Rows toggled on this view stay put until the filter changes, so a mis-click can be undone. */
  const [pinned, setPinned] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<BuildRequest | null>(null);

  const items = useMemo(() => {
    if (!db) return null;
    const text = fold(query.trim());
    const digits = query.replace(/\D/g, "").replace(/^0/, "");
    return db.builds
      .filter((build) => {
        if (filter !== "tumu" && !pinned.includes(build.id) && (filter === "bekleyen" ? build.handled : !build.handled)) return false;
        if (!text) return true;
        return fold(`${build.name} ${build.apps} ${build.note}`).includes(text) || (digits.length >= 3 && build.phone.includes(digits));
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db, filter, pinned, query]);

  const counts = {
    bekleyen: db?.builds.filter((build) => !build.handled).length ?? 0,
    tamamlanan: db?.builds.filter((build) => build.handled).length ?? 0,
    tumu: db?.builds.length ?? 0,
  };

  return (
    <>
      <AdminPageHeader
        title="Sistem Talepleri"
        description="Ziyaretçilerin “Bana sistem topla” formuyla bıraktığı talepler. Öneri yazınca müşterinin talep sayfasında görünür."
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
        placeholder="İsim, program ya da telefon ara"
      />

      <div className="mt-4">
        {items === null && <LoadingBlock />}
        {items !== null && items.length === 0 && (
          <EmptyState
            icon={Cpu}
            className="bg-canvas"
            title={query ? "Aramaya uyan talep yok" : filter === "bekleyen" ? "Bekleyen talep yok" : "Talep yok"}
          >
            Ziyaretçiler &ldquo;Bana sistem topla&rdquo; formunu doldurduğunda burada görünür.
          </EmptyState>
        )}
        {db && items !== null && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((build) => {
              const extras = [build.includeMonitor && "Monitör dahil", build.includePeripherals && "Çevre birimleri dahil"].filter(Boolean);
              return (
                <li key={build.id}>
                  <InboxCard
                    name={build.name}
                    createdAt={build.createdAt}
                    handled={build.handled}
                    onHandled={(handled) => {
                      setPinned((current) => (current.includes(build.id) ? current : [...current, build.id]));
                      mutateDb((current) => setBuildHandled(current, build.id, handled));
                    }}
                    context={
                      <div className="mt-1">
                        <p className="font-display text-base font-bold tabular-nums text-fg">{formatPrice(build.budget)}</p>
                        <p className="mt-0.5 text-xs text-subtle">
                          {[buildUsageLabels[build.usage], ...extras].join(" · ")}
                        </p>
                      </div>
                    }
                    message={[build.apps && `Oyunlar / programlar: ${build.apps}`, build.note].filter(Boolean).join("\n\n")}
                    extra={
                      <>
                        <WizardParts build={build} />
                        <ProposalPanel build={build} listings={db.listings} />
                      </>
                    }
                    contact={<ContactActions phone={build.phone} name={build.name} verified={build.phoneVerified} />}
                    menu={
                      <IconButton label={`${build.name} talebini sil`} onClick={() => setToDelete(build)} className="size-8 text-danger">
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
          {toDelete?.name} adlı kişinin {toDelete ? formatPrice(toDelete.budget) : ""} bütçeli sistem talebi kalıcı olarak silinecek.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setToDelete(null)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (toDelete) mutateDb((current) => deleteBuildRequest(current, toDelete.id));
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
