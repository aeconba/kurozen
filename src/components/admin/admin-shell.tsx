"use client";

import {
  AlertTriangle,
  Boxes,
  ChevronRight,
  ExternalLink,
  Inbox,
  KeyRound,
  Keyboard,
  LayoutDashboard,
  Loader2,
  LogOut,
  Cpu,
  Menu,
  MessageSquareHeart,
  MessageCircleQuestion,
  MessageSquareQuote,
  ChartColumn,
  MessagesSquare,
  Gpu,
  Newspaper,
  Rss,
  PackageOpen,
  PackageSearch,
  Plus,
  UserRound,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { enterAdminDemo, leaveAdminDemo, useAdminDemo, useDb, useHydrated } from "@/lib/client-store";
import { withBase } from "@/lib/base-path";
import { serverMode } from "@/lib/api";
import { adminLogout, useAdminSession } from "@/lib/admin-session";
import { useOpenQuestions, useUnreadMessages } from "@/lib/admin-unread";
import { onSyncError, useSyncStatus } from "@/lib/server-db";
import { useToast } from "../ui/toast";
import { AdminFirstPassword, AdminLogin, ChangePasswordDialog } from "./admin-auth";
import { Logo, Mark } from "../brand";
import { ThemeToggle } from "../theme-toggle";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { LoadingBlock } from "../ui/states";
import { CommandPalette } from "./admin-command";
import { Kbd } from "./admin-ui";

const AdminGate = () => (
  <div className="grid min-h-dvh lg:grid-cols-2">
    <div aria-hidden className="dark hidden flex-col justify-between bg-canvas p-12 text-fg lg:flex">
      <Logo size="lg" tone="white" className="self-start" />
      <Mark tone="white" className="w-32 self-start" />
      <p className="text-xs text-subtle">Kurozen Gear · Yönetim paneli (demo)</p>
    </div>
    <main id="icerik" tabIndex={-1} className="flex items-center justify-center px-4 py-16 outline-none">
      <div className="w-full max-w-md">
        <Logo size="lg" className="lg:hidden" />
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight lg:mt-0">Yönetim Paneli (Demo)</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Teklifleri incele, durumlarını değiştir, ilan yayınla ve gelen talepleri takip et. Demo sürümünde gerçek bir
          yönetici girişi yoktur.
        </p>
        <div className="mt-6 flex gap-3 rounded-xl border border-warn/30 bg-warn-soft p-4 text-sm leading-relaxed text-warn">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Bu ekran güvenli değildir: erişim kontrolü yalnızca tarayıcıda yapılır ve tüm veriler bu tarayıcıda
            saklanır. Canlı kullanımda yönetici girişi ve yetkilendirme sunucu tarafında uygulanmalıdır.
          </p>
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" onClick={enterAdminDemo}>
            Demo yönetici olarak devam et
          </Button>
          <ButtonLink href="/" size="lg" variant="ghost">
            Siteye dön
          </ButtonLink>
        </div>
      </div>
    </main>
  </div>
);

const useCounts = () => {
  const db = useDb();
  const session = useAdminSession();
  const messages = useUnreadMessages(session.status === "signed-in");
  const questions = useOpenQuestions();
  if (!db) return null;
  return {
    offers: db.offers.filter((offer) => offer.status === "inceleniyor").length,
    interests: db.interests.filter((interest) => !interest.handled).length,
    requests: db.requests.filter((request) => !request.handled).length,
    builds: db.builds.filter((build) => !build.handled).length,
    messages,
    questions,
  };
};

type NavItem = {
  href: string;
  label: string;
  icon: typeof Inbox;
  key: string;
  exact?: boolean;
  also?: string;
  count?: "offers" | "interests" | "requests" | "builds" | "messages" | "questions";
  /** Needs the PHP server; the preview build leaves it out. */
  serverOnly?: boolean;
};

const allGroups: Array<{ title: string; items: NavItem[]; serverOnly?: boolean }> = [
  {
    title: "Genel",
    items: [
      {
        href: "/yonetim/",
        label: "Genel Bakış",
        icon: LayoutDashboard,
        key: "o",
        exact: true,
      },
      {
        href: "/yonetim/raporlar/",
        label: "Raporlar",
        icon: ChartColumn,
        key: "f",
        serverOnly: true,
      },
    ],
  },
  {
    title: "İş akışı",
    items: [
      {
        href: "/yonetim/teklifler/",
        label: "Teklifler",
        icon: Inbox,
        key: "t",
        also: "/yonetim/teklif/",
        count: "offers",
      },
      {
        href: "/yonetim/ilanlar/",
        label: "İlanlar",
        icon: PackageOpen,
        key: "i",
        also: "/yonetim/ilan/",
      },
      {
        href: "/yonetim/stok/",
        label: "Stok",
        icon: Boxes,
        key: "s",
      },
    ],
  },
  {
    title: "Müşteriler",
    items: [
      {
        href: "/yonetim/ilgi/",
        label: "İlgi Bildirimleri",
        icon: MessageSquareHeart,
        key: "b",
        count: "interests",
      },
      {
        href: "/yonetim/talepler/",
        label: "Parça Talepleri",
        icon: PackageSearch,
        key: "p",
        count: "requests",
      },
      {
        href: "/yonetim/sistem/",
        label: "Sistem Talepleri",
        icon: Cpu,
        key: "y",
        count: "builds",
      },
      {
        href: "/yonetim/musteriler/",
        label: "Müşteriler",
        icon: UserRound,
        key: "c",
        serverOnly: true,
      },
      {
        href: "/yonetim/garanti/",
        label: "Garanti Talepleri",
        icon: ShieldPlus,
        key: "w",
        serverOnly: true,
      },
      {
        href: "/yonetim/sorular/",
        label: "İlan Soruları",
        icon: MessageCircleQuestion,
        key: "q",
        count: "questions",
        serverOnly: true,
      },
      {
        href: "/yonetim/yorumlar/",
        label: "Alıcı Yorumları",
        icon: MessageSquareQuote,
        key: "r",
        serverOnly: true,
      },
      {
        href: "/yonetim/blog/",
        label: "Blog",
        icon: Newspaper,
        key: "l",
        serverOnly: true,
      },
      {
        href: "/yonetim/haberler/",
        label: "KurozenNews",
        icon: Rss,
        key: "h",
        serverOnly: true,
      },
      {
        href: "/yonetim/sihirbaz/",
        label: "PC Sihirbazı",
        icon: Gpu,
        key: "z",
        serverOnly: true,
      },
    ],
  },
  {
    title: "Ekip",
    serverOnly: true,
    items: [
      {
        href: "/yonetim/mesajlar/",
        label: "Mesajlar",
        icon: MessagesSquare,
        key: "m",
        count: "messages",
      },
      {
        href: "/yonetim/kullanicilar/",
        label: "Kullanıcılar",
        icon: Users,
        key: "u",
      },
      {
        href: "/yonetim/guvenlik/",
        label: "Güvenlik",
        icon: ShieldCheck,
        key: "v",
      },
      {
        href: "/yonetim/ayarlar/",
        label: "Ayarlar",
        icon: Settings,
        key: "a",
      },
    ],
  },
];

/** Team pages need the PHP server, so the demo build leaves them out. */
const navGroups = allGroups
  .filter((group) => serverMode || !group.serverOnly)
  .map((group) => ({ ...group, items: group.items.filter((item) => serverMode || !item.serverOnly) }));

const allItems = navGroups.flatMap((group) => group.items);

const isActive = (item: NavItem, pathname: string) =>
  item.exact
    ? pathname === item.href
    : pathname.startsWith(item.href) || Boolean(item.also && pathname.startsWith(item.also));

const crumbs = (pathname: string): Array<{ label: string; href?: string }> => {
  if (pathname.startsWith("/yonetim/teklif/"))
    return [{ label: "Teklifler", href: "/yonetim/teklifler/" }, { label: "Teklif" }];
  if (pathname.startsWith("/yonetim/satis/"))
    return [{ label: "İlanlar", href: "/yonetim/ilanlar/" }, { label: "Teslim Tutanağı" }];
  if (pathname.startsWith("/yonetim/ilan/"))
    return [{ label: "İlanlar", href: "/yonetim/ilanlar/" }, { label: "İlan" }];
  const item = allItems.find((entry) => isActive(entry, pathname));
  return [{ label: item?.label ?? "Yönetim" }];
};

const shortcuts: Array<{ keys: string[]; label: string }> = [
  { keys: ["⌘", "K"], label: "Ara (Ctrl + K da olur)" },
  { keys: ["/"], label: "Ara" },
  { keys: ["G", "O"], label: "Genel Bakış" },
  { keys: ["G", "T"], label: "Teklifler" },
  { keys: ["G", "İ"], label: "İlanlar" },
  { keys: ["G", "S"], label: "Stok" },
  { keys: ["G", "B"], label: "İlgi Bildirimleri" },
  { keys: ["G", "P"], label: "Parça Talepleri" },
  { keys: ["G", "Y"], label: "Sistem Talepleri" },
  ...(serverMode
    ? [
        { keys: ["G", "F"], label: "Raporlar" },
        { keys: ["G", "C"], label: "Müşteriler" },
        { keys: ["G", "W"], label: "Garanti Talepleri" },
        { keys: ["G", "Q"], label: "İlan Soruları" },
        { keys: ["G", "R"], label: "Alıcı Yorumları" },
        { keys: ["G", "L"], label: "Blog" },
        { keys: ["G", "Z"], label: "PC Sihirbazı" },
        { keys: ["G", "M"], label: "Mesajlar" },
        { keys: ["G", "U"], label: "Kullanıcılar" },
        { keys: ["G", "V"], label: "Güvenlik" },
        { keys: ["G", "A"], label: "Ayarlar" },
      ]
    : []),
  { keys: ["N"], label: "Yeni ilan" },
  { keys: ["J"], label: "Teklif sayfasında: sonraki teklif" },
  { keys: ["K"], label: "Teklif sayfasında: önceki teklif" },
  { keys: ["?"], label: "Bu listeyi aç" },
];

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** Global admin shortcuts. Single keys are ignored while typing in a field. */
const useShortcuts = (open: { search: () => void; help: () => void }) => {
  const router = useRouter();
  const pendingG = useRef(0);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open.search();
        return;
      }
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTyping(event.target) ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = event.key.toLocaleLowerCase("tr");
      if (Date.now() - pendingG.current < 1200) {
        pendingG.current = 0;
        const target = allItems.find((item) => item.key === key || (key === "ı" && item.key === "i"));
        if (target) {
          event.preventDefault();
          router.push(target.href);
        }
        return;
      }
      if (key === "g") pendingG.current = Date.now();
      else if (key === "/") {
        event.preventDefault();
        open.search();
      } else if (event.key === "?") open.help();
      else if (key === "n") router.push("/yonetim/ilan/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, router]);
};

const SidebarNav = ({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) => {
  const counts = useCounts();
  return (
    <nav aria-label="Yönetim menüsü" className="flex flex-col gap-6 lg:gap-5">
      {navGroups.map((group) => (
        <div key={group.title}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">{group.title}</p>
          <ul className="mt-2 flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(item, pathname);
              const count = item.count && counts ? counts[item.count] : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors lg:h-9",
                      active ? "bg-raised text-fg" : "text-muted hover:bg-surface hover:text-fg",
                    )}
                  >
                    <item.icon
                      className={cn("size-4", active ? "text-fg" : "text-subtle group-hover:text-fg")}
                      aria-hidden
                    />
                    {item.label}
                    {count > 0 && (
                      <span className="ml-auto rounded-md bg-inverse px-1.5 text-xs font-semibold leading-5 tabular-nums text-inverse-fg">
                        <span className="sr-only">{item.count === "messages" ? ", okunmamış: " : ", bekleyen: "}</span>
                        {count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
};

const AccountCard = () => {
  const session = useAdminSession();
  const [passwordOpen, setPasswordOpen] = useState(false);
  if (session.status !== "signed-in") return null;
  const { user } = session;
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line p-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-inverse text-sm font-semibold uppercase text-inverse-fg"
      >
        {user.displayName.slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.displayName}</p>
        <p className="truncate text-xs text-subtle">@{user.username}</p>
      </div>
      <IconButton label="Şifremi değiştir" onClick={() => setPasswordOpen(true)}>
        <KeyRound className="size-4" aria-hidden />
      </IconButton>
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
};

const SidebarFooter = () => (
  <div className="flex flex-col gap-3">
    {serverMode ? (
      <AccountCard />
    ) : (
      <div className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-xs leading-relaxed text-warn">
        <p className="flex items-center gap-1.5 font-semibold">
          <ShieldAlert className="size-3.5" aria-hidden />
          Demo · güvenli değil
        </p>
        <p className="mt-1">
          Erişim kontrolü yok, veriler yalnızca bu tarayıcıda. Canlıda sunucu tarafı yetkilendirme gerekir.
        </p>
      </div>
    )}
    <div className="flex items-center justify-between gap-1">
      <a
        href={withBase("/")}
        target="_blank"
        rel="noopener"
        className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-fg"
      >
        <ExternalLink className="size-4" aria-hidden />
        Siteyi aç
        <span className="sr-only">(yeni sekme)</span>
      </a>
      <div className="flex items-center">
        <ThemeToggle />
        <IconButton
          label={serverMode ? "Çıkış yap" : "Demo oturumunu kapat"}
          onClick={serverMode ? () => void adminLogout() : leaveAdminDemo}
        >
          <LogOut className="size-5" aria-hidden />
        </IconButton>
      </div>
    </div>
  </div>
);

const SearchButton = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "flex h-10 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-sm text-subtle transition-colors hover:border-line-strong hover:text-fg",
      className,
    )}
  >
    <Search className="size-4" aria-hidden />
    <span className="flex-1 text-left">Ara</span>
    <span className="hidden items-center gap-1 sm:flex" aria-hidden>
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </span>
  </button>
);

/** Phones: the pages used most, one thumb away. Hidden on pages that have their own bottom bar (editors). */
const MobileTabBar = ({ pathname, onMenu }: { pathname: string; onMenu: () => void }) => {
  const counts = useCounts();
  const tabs = allItems.filter((item) => ["/yonetim/", "/yonetim/teklifler/", "/yonetim/ilanlar/"].includes(item.href));
  const tabClass = (active: boolean) =>
    cn(
      "relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
      active ? "text-fg" : "text-subtle",
    );
  return (
    <nav
      aria-label="Hızlı geçiş"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-canvas/85 lg:hidden"
    >
      <ul className="flex">
        {tabs.map((item) => {
          const active = isActive(item, pathname);
          const count = item.count && counts ? counts[item.count] : 0;
          return (
            <li key={item.href} className="flex flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
                <span className="relative">
                  <item.icon className="size-5" aria-hidden />
                  {count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-inverse px-1 text-center text-[10px] font-bold leading-4 tabular-nums text-inverse-fg">
                      <span className="sr-only">, bekleyen: </span>
                      {count}
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <Link href="/yonetim/ilan/" className={tabClass(false)}>
            <Plus className="size-5" aria-hidden />
            Yeni ilan
          </Link>
        </li>
        <li className="flex flex-1">
          <button type="button" onClick={onMenu} className={tabClass(false)} aria-haspopup="dialog">
            <Menu className="size-5" aria-hidden />
            Menü
          </button>
        </li>
      </ul>
    </nav>
  );
};

const MobileDrawer = ({
  open,
  onClose,
  pathname,
  onSearch,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  onSearch: () => void;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label="Yönetim menüsü"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="m-0 h-dvh max-h-dvh w-[86vw] max-w-80 border-r border-line bg-canvas p-0 text-fg"
    >
      {open && (
        <div className="flex h-full flex-col gap-6 p-4">
          <div className="flex items-center justify-between">
            <Logo size="sm" />
            <IconButton label="Menüyü kapat" onClick={onClose}>
              <X className="size-5" aria-hidden />
            </IconButton>
          </div>
          <SearchButton
            onClick={() => {
              onClose();
              onSearch();
            }}
          />
          <div className="flex-1 overflow-y-auto">
            <SidebarNav pathname={pathname} onNavigate={onClose} />
          </div>
          <SidebarFooter />
        </div>
      )}
    </dialog>
  );
};

/** Server build: shows while admin changes are being saved, and when one could not be saved. */
const SyncIndicator = () => {
  const status = useSyncStatus();
  const toast = useToast();
  useEffect(() => onSyncError((message) => toast(message, "danger")), [toast]);
  if (!serverMode || status === "idle") return null;
  return (
    <span role="status" className={cn("flex items-center gap-1.5 text-xs", status === "error" ? "text-danger" : "text-subtle")}>
      {status === "saving" ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <AlertTriangle className="size-3.5" aria-hidden />
      )}
      <span className="hidden sm:inline">{status === "saving" ? "Kaydediliyor…" : "Kaydedilemedi"}</span>
    </span>
  );
};

export const AdminShell = ({ children }: { children: ReactNode }) => {
  const hydrated = useHydrated();
  const admin = useAdminDemo();
  const session = useAdminSession();
  const pathname = usePathname();
  // Editors and the chat keep their own bar at the bottom of the screen.
  const showTabBar = !["/yonetim/ilan/", "/yonetim/teklif/", "/yonetim/mesajlar/"].some((prefix) => pathname.startsWith(prefix));
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openers] = useState(() => ({
    search: () => setSearchOpen(true),
    help: () => setHelpOpen(true),
  }));
  useShortcuts(openers);

  if (!hydrated || (serverMode && session.status === "loading")) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24">
        <LoadingBlock rows={2} />
      </div>
    );
  }
  if (serverMode) {
    if (session.status === "signed-out") return <AdminLogin />;
    if (session.status === "signed-in" && session.user.mustChangePassword)
      return <AdminFirstPassword user={session.user} />;
  } else if (!admin) return <AdminGate />;

  const trail = crumbs(pathname);

  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <div className="hidden border-r border-line bg-canvas lg:block">
        <aside className="sticky top-0 flex h-dvh flex-col gap-5 p-4">
          <Link href="/yonetim/" aria-label="Yönetim paneli ana sayfa" className="flex flex-col items-start gap-2 px-2 pt-1">
            <Logo size="sm" label="" />
            <span className="rounded border border-line px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-subtle">
              Yönetim
            </span>
          </Link>
          <SearchButton onClick={() => setSearchOpen(true)} />
          <div className="flex-1 overflow-y-auto">
            <SidebarNav pathname={pathname} />
          </div>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs text-subtle transition-colors hover:bg-surface hover:text-fg"
          >
            <Keyboard className="size-4" aria-hidden />
            Klavye kısayolları
            <span className="ml-auto" aria-hidden>
              <Kbd>?</Kbd>
            </span>
          </button>
          <SidebarFooter />
        </aside>
      </div>

      <div className="flex min-w-0 flex-col">
        {!serverMode && (
          <aside aria-label="Demo bildirimi" className="border-b border-warn/30 bg-warn-soft px-4 py-1.5 text-xs text-warn lg:hidden">
            <span className="font-semibold">Demo yönetim paneli.</span> Erişim kontrolü yok, veriler yalnızca bu
            tarayıcıda.
          </aside>
        )}
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/85">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-6 lg:px-8">
            <IconButton label="Menüyü aç" onClick={() => setMenuOpen(true)} className="lg:hidden">
              <Menu className="size-5" aria-hidden />
            </IconButton>
            <nav aria-label="Konum" className="min-w-0 flex-1">
              <ol className="flex items-center gap-1.5 text-sm">
                <li className="hidden text-subtle sm:block">Yönetim</li>
                {trail.map((crumb, index) => (
                  <li key={crumb.label} className="flex min-w-0 items-center gap-1.5">
                    <ChevronRight
                      className={cn("size-3.5 shrink-0 text-subtle", index === 0 && "hidden sm:block")}
                      aria-hidden
                    />
                    {crumb.href ? (
                      <Link href={crumb.href} className="truncate text-muted hover:text-fg">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span aria-current="page" className="truncate font-semibold">
                        {crumb.label}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
            <SyncIndicator />
            <IconButton label="Ara" onClick={() => setSearchOpen(true)} className="lg:hidden">
              <Search className="size-5" aria-hidden />
            </IconButton>
            <ButtonLink href="/yonetim/ilan/" size="sm" className="hidden sm:inline-flex">
              <Plus className="size-4" aria-hidden />
              Yeni ilan
            </ButtonLink>
          </div>
        </header>
        <main
          id="icerik"
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8 lg:px-8 lg:pb-8",
            showTabBar && "pb-[calc(5rem+env(safe-area-inset-bottom))]",
          )}
        >
          <div className="mx-auto max-w-[1280px]">{children}</div>
        </main>
      </div>
      {showTabBar && <MobileTabBar pathname={pathname} onMenu={() => setMenuOpen(true)} />}

      <MobileDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        pathname={pathname}
        onSearch={() => setSearchOpen(true)}
      />
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Klavye kısayolları" size="sm">
        <ul className="divide-y divide-line">
          {shortcuts.map((shortcut) => (
            <li key={shortcut.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <span className="text-muted">{shortcut.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {shortcut.keys.map((key, index) => (
                  <span key={`${key}-${index}`} className="flex items-center gap-1">
                    {index > 0 && shortcut.keys[0] === "G" && <span className="text-xs text-subtle">sonra</span>}
                    <Kbd>{key}</Kbd>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-subtle">Bir alana yazarken tek tuşlu kısayollar çalışmaz.</p>
      </Dialog>
    </div>
  );
};

export const AdminPageHeader = ({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) => (
  <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
      {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
  </div>
);
