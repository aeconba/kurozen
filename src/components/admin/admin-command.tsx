"use client";

import {
  Boxes,
  CornerDownLeft,
  Cpu,
  FileText,
  Inbox,
  LayoutDashboard,
  MessageSquareHeart,
  MessagesSquare,
  PackageOpen,
  PackageSearch,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  MessageSquareQuote,
  ChartColumn,
  ShieldPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { adminSearch } from "@/lib/admin";
import { fold } from "@/lib/domain";
import { useDb } from "@/lib/client-store";
import { serverMode } from "@/lib/api";
import { cn } from "../ui/cn";
import { Kbd } from "./admin-ui";

type Entry = {
  id: string;
  group: string;
  title: string;
  detail?: string;
  href: string;
  icon: typeof Search;
};

const pages: Entry[] = [
  {
    id: "p-genel",
    group: "Sayfalar",
    title: "Genel Bakış",
    href: "/yonetim/",
    icon: LayoutDashboard,
  },
  {
    id: "p-teklif",
    group: "Sayfalar",
    title: "Teklifler",
    href: "/yonetim/teklifler/",
    icon: Inbox,
  },
  {
    id: "p-incele",
    group: "Sayfalar",
    title: "İncelenecek teklifler",
    href: "/yonetim/teklifler/?durum=inceleniyor",
    icon: Inbox,
  },
  {
    id: "p-ilan",
    group: "Sayfalar",
    title: "İlanlar",
    href: "/yonetim/ilanlar/",
    icon: PackageOpen,
  },
  {
    id: "p-stok",
    group: "Sayfalar",
    title: "Stok",
    href: "/yonetim/stok/",
    icon: Boxes,
  },
  {
    id: "p-ilgi",
    group: "Sayfalar",
    title: "İlgi Bildirimleri",
    href: "/yonetim/ilgi/",
    icon: MessageSquareHeart,
  },
  {
    id: "p-talep",
    group: "Sayfalar",
    title: "Parça Talepleri",
    href: "/yonetim/talepler/",
    icon: PackageSearch,
  },
  {
    id: "p-sistem",
    group: "Sayfalar",
    title: "Sistem Talepleri",
    href: "/yonetim/sistem/",
    icon: Cpu,
  },
  ...(serverMode
    ? [
        { id: "p-rapor", group: "Sayfalar", title: "Raporlar", href: "/yonetim/raporlar/", icon: ChartColumn },
        { id: "p-musteri", group: "Sayfalar", title: "Müşteriler", href: "/yonetim/musteriler/", icon: UserRound },
        { id: "p-garanti", group: "Sayfalar", title: "Garanti Talepleri", href: "/yonetim/garanti/", icon: ShieldPlus },
        { id: "p-yorum", group: "Sayfalar", title: "Alıcı Yorumları", href: "/yonetim/yorumlar/", icon: MessageSquareQuote },
        { id: "p-mesaj", group: "Sayfalar", title: "Mesajlar", href: "/yonetim/mesajlar/", icon: MessagesSquare },
        { id: "p-kullanici", group: "Sayfalar", title: "Kullanıcılar", href: "/yonetim/kullanicilar/", icon: Users },
        { id: "p-guvenlik", group: "Sayfalar", title: "Güvenlik", href: "/yonetim/guvenlik/", icon: ShieldCheck },
      ]
    : []),
  {
    id: "a-yeni",
    group: "İşlemler",
    title: "Yeni ilan oluştur",
    href: "/yonetim/ilan/",
    icon: Plus,
  },
];

const groupIcon: Record<string, typeof Search> = {
  Teklifler: Inbox,
  İlanlar: PackageOpen,
  "İlgi Bildirimleri": MessageSquareHeart,
  "Parça Talepleri": PackageSearch,
};

/** ⌘K search over pages and every admin record. Combobox + listbox, fully keyboard driven. */
export const CommandPalette = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const db = useDb();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery("");
      setActive(0);
      dialog.showModal();
      inputRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const text = fold(query.trim());
    const pageHits = text ? pages.filter((page) => fold(page.title).includes(text)) : pages;
    const records = db
      ? adminSearch(db, query).map((result) => ({
          ...result,
          icon: groupIcon[result.group] ?? FileText,
        }))
      : [];
    return [...records, ...pageHits];
  }, [db, query]);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (entries.length ? (index + 1) % entries.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (entries.length ? (index - 1 + entries.length) % entries.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(entries[active]);
    }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  let lastGroup = "";

  return (
    <dialog
      ref={ref}
      aria-label="Yönetimde ara"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="mx-auto mt-[12dvh] w-[calc(100%-2rem)] max-w-xl rounded-xl border border-line bg-canvas p-0 text-fg shadow-2xl"
    >
      {open && (
        <div className="flex max-h-[70dvh] flex-col">
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search className="size-4 shrink-0 text-subtle" aria-hidden />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={entries.length ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              aria-label="Teklif, ilan, kişi ya da sayfa ara"
              placeholder="Teklif no, ilan, isim, telefon ya da sayfa…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              className="h-14 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle"
            />
            <Kbd>Esc</Kbd>
          </div>
          <ul id={listId} role="listbox" aria-label="Sonuçlar" className="flex-1 overflow-y-auto p-2">
            {entries.length === 0 && (
              <li role="presentation" className="px-3 py-10 text-center text-sm text-muted">
                &ldquo;{query}&rdquo; için sonuç yok.
              </li>
            )}
            {entries.map((entry, index) => {
              const header = entry.group !== lastGroup ? entry.group : null;
              lastGroup = entry.group;
              return (
                <li key={`${entry.group}-${entry.id}`} role="presentation">
                  {header && (
                    <p
                      role="presentation"
                      className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-subtle"
                    >
                      {header}
                    </p>
                  )}
                  <div
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseMove={() => setActive(index)}
                    onClick={() => go(entry)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
                      index === active ? "bg-raised" : "",
                    )}
                  >
                    <entry.icon className="size-4 shrink-0 text-subtle" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{entry.title}</span>
                      {entry.detail && <span className="block truncate text-xs text-subtle">{entry.detail}</span>}
                    </span>
                    {index === active && <CornerDownLeft className="size-3.5 shrink-0 text-subtle" aria-hidden />}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-subtle">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> gez
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Enter</Kbd> aç
            </span>
          </div>
        </div>
      )}
    </dialog>
  );
};
