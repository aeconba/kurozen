"use client";

import { ChevronDown, ChevronRight, Heart, LogIn, Menu, User, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFavorites, useSession } from "@/lib/client-store";
import { serverMode } from "@/lib/api";
import { nav as allNav, type NavItem } from "@/lib/site-config";

/** Pages that only exist on the live site (the blog) are left out of the demo build's menus. */
const nav = {
  primary: allNav.primary.filter((item) => serverMode || !item.serverOnly),
  more: allNav.more.filter((item) => serverMode || !item.serverOnly),
};
import { Logo } from "./brand";
import { ThemeToggle } from "./theme-toggle";
import { ButtonLink, IconButton } from "./ui/button";
import { cn } from "./ui/cn";

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

const FavoritesLink = () => {
  const favorites = useFavorites();
  const count = favorites?.length ?? 0;
  return (
    <Link
      href="/favoriler/"
      aria-label={count > 0 ? `Favorilerim, ${count} ilan` : "Favorilerim"}
      title="Favorilerim"
      className="relative inline-flex size-10 items-center justify-center rounded-md text-fg transition-colors hover:bg-raised"
    >
      <Heart className={cn("size-5", count > 0 && "fill-current")} aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-inverse px-1 text-[10px] font-bold tabular-nums text-inverse-fg"
        >
          {count}
        </span>
      )}
    </Link>
  );
};

/** Signed in: "Hesabım". Signed out: separate "Giriş yap" and "Kayıt ol", since sign-in needs only the e-mail. */
const AccountLinks = ({ className, prominent }: { className?: string; prominent?: boolean }) => {
  const { ready, session } = useSession();
  if (!ready) return <span aria-hidden className={cn("inline-block h-9 w-40", className)} />;
  if (session) {
    return (
      <ButtonLink href="/hesabim/" variant={prominent ? "secondary" : "ghost"} size={prominent ? "md" : "sm"} className={className}>
        <User className="size-4" aria-hidden />
        Hesabım
      </ButtonLink>
    );
  }
  return (
    <>
      <ButtonLink href="/giris/" variant={prominent ? "secondary" : "ghost"} size={prominent ? "md" : "sm"} className={className}>
        <LogIn className="size-4" aria-hidden />
        Giriş yap
      </ButtonLink>
      {/* In the bar only where it fits; the sign-in page and the mobile menu link to it too. */}
      <ButtonLink
        href="/kayit/"
        variant="secondary"
        size={prominent ? "md" : "sm"}
        className={prominent ? className : "hidden min-[1400px]:inline-flex"}
      >
        <UserPlus className="size-4" aria-hidden />
        Kayıt ol
      </ButtonLink>
    </>
  );
};

/** "Daha Fazla": the menu items that do not fit the desktop bar. Closes on Escape, outside click and navigation. */
const MoreMenu = ({ pathname }: { pathname: string }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const active = nav.more.some((item) => isActive(pathname, item.href));
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="daha-fazla-menu"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative inline-flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
          active || open ? "text-fg" : "text-muted hover:text-fg",
          active && "after:absolute after:inset-x-3 after:-bottom-[14px] after:h-0.5 after:bg-fg",
        )}
      >
        Daha Fazla
        <ChevronDown className={cn("size-4 transition-transform duration-150", open && "rotate-180")} aria-hidden />
      </button>
      <div
        id="daha-fazla-menu"
        hidden={!open}
        className="absolute left-0 top-full z-50 mt-3 w-72 rounded-xl border border-line bg-canvas p-1.5 shadow-lg"
      >
        <ul>
          {nav.more.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className="block rounded-lg px-3 py-2.5 transition-colors duration-150 hover:bg-surface focus-visible:bg-surface"
              >
                <span className="block text-sm font-semibold text-fg">{item.label}</span>
                {item.description && <span className="mt-0.5 block text-xs text-muted">{item.description}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

const MobileLink = ({ item, pathname }: { item: NavItem; pathname: string }) => {
  const active = isActive(pathname, item.href);
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-14 items-center justify-between rounded-lg px-3 font-display text-lg font-semibold transition-colors duration-150",
          active ? "bg-surface text-fg" : "text-muted hover:bg-surface hover:text-fg",
        )}
      >
        {item.label}
        <ChevronRight className={cn("size-5", active ? "text-fg" : "text-subtle")} aria-hidden />
      </Link>
    </li>
  );
};

/** The account block at the top of the mobile menu: two clear buttons when signed out, "Hesabım" when signed in. */
const MobileAccount = () => {
  const { ready, session } = useSession();
  if (!ready) return <div aria-hidden className="h-[124px]" />;
  if (session) {
    return (
      <Link
        href="/hesabim/"
        className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-inverse text-inverse-fg">
          <User className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold">Hesabım</span>
          <span className="block text-sm text-muted">Tekliflerin, favorilerin ve bildirimlerin</span>
        </span>
        <ChevronRight className="size-5 text-subtle" aria-hidden />
      </Link>
    );
  }
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-display text-base font-bold">Hesabına giriş yap</p>
      <p className="mt-1 text-sm text-muted">Tekliflerini ve favorilerini her cihazdan takip et.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <ButtonLink href="/giris/" size="md">
          <LogIn className="size-4" aria-hidden />
          Giriş yap
        </ButtonLink>
        <ButtonLink href="/kayit/" size="md" variant="secondary">
          <UserPlus className="size-4" aria-hidden />
          Kayıt ol
        </ButtonLink>
      </div>
    </div>
  );
};

/** Signed out on a phone: a small "Giriş" in the bar itself, so signing in is one tap away. */
const MobileSignIn = () => {
  const { ready, session } = useSession();
  if (!ready || session) return null;
  return (
    <ButtonLink href="/giris/" size="sm" variant="secondary" className="sm:hidden">
      Giriş
    </ButtonLink>
  );
};

/** Full-screen menu that slides in from the left. Escape, the close button and navigation close it. */
const MobileMenu = ({ open, onClose, pathname }: { open: boolean; onClose: () => void; pathname: string }) => {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      previous?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div
      id="mobil-menu"
      inert={!open}
      className={cn(
        "fixed inset-0 z-50 transition-[visibility] duration-300 xl:hidden motion-reduce:transition-none",
        !open && "pointer-events-none invisible",
      )}
    >
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/60 transition-opacity duration-300 motion-reduce:transition-none",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menü"
        className={cn(
          "absolute inset-y-0 left-0 flex w-full flex-col bg-canvas shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none sm:max-w-sm sm:border-r sm:border-line",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
          <Link href="/" aria-label="Kurozen Gear ana sayfa" className="-ml-1 flex h-10 items-center px-1" onClick={onClose}>
            <Logo label="" />
          </Link>
          <IconButton ref={closeButton} label="Menüyü kapat" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </IconButton>
        </div>
        <nav aria-label="Mobil menü" className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
          <MobileAccount />
          <ul className="mt-5 flex flex-col gap-1">
            <MobileLink item={{ href: "/", label: "Ana Sayfa" }} pathname={pathname} />
            {[...nav.primary.filter((item) => !item.desktopOnly), ...nav.more.filter((item) => item.mobile)].map((item) => (
              <MobileLink key={item.href} item={item} pathname={pathname} />
            ))}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-4 sm:px-6">
          <ButtonLink href="/sistemini-sat/" className="flex-1">
            Sistemini Sat
          </ButtonLink>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
};

export const SiteHeader = () => {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
          <IconButton
            label="Menüyü aç"
            aria-expanded={menuOpen}
            aria-controls="mobil-menu"
            onClick={() => setMenuOpen(true)}
            className="-ml-2 xl:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </IconButton>
          <Link href="/" aria-label="Kurozen Gear ana sayfa" className="-ml-1 flex h-10 shrink-0 items-center px-1">
            <Logo label="" />
          </Link>

          <nav aria-label="Ana menü" className="ml-4 hidden xl:block">
            <ul className="flex items-center gap-1">
              {nav.primary.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive(pathname, item.href) ? "page" : undefined}
                    className={cn(
                      "relative whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors duration-150",
                      item.highlight ? "font-semibold" : "font-medium",
                      isActive(pathname, item.href)
                        ? "text-fg after:absolute after:inset-x-3 after:-bottom-[14px] after:h-0.5 after:bg-fg"
                        : item.highlight
                          ? "text-fg hover:text-muted"
                          : "text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <MoreMenu pathname={pathname} />
              </li>
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle className="max-sm:hidden" />
            <FavoritesLink />
            <MobileSignIn />
            <AccountLinks className="hidden sm:inline-flex" />
            {/* From xl the menu bar carries "Sistemini Sat" next to İlanlar; below that, this button does. */}
            <ButtonLink href="/sistemini-sat/" size="sm" className="hidden md:inline-flex xl:hidden">
              Sistemini Sat
            </ButtonLink>
          </div>
        </div>
      </header>
      <MobileMenu open={menuOpen} onClose={closeMenu} pathname={pathname} />
    </>
  );
};
