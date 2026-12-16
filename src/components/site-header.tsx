"use client";

import { ChevronDown, Heart, LogIn, Menu, User, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
      <ButtonLink href="/kayit/" variant="secondary" size={prominent ? "md" : "sm"} className={prominent ? className : "hidden min-[1400px]:inline-flex"}>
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

const MobileLink = ({ item, pathname }: { item: NavItem; pathname: string }) => (
  <li>
    <Link
      href={item.href}
      aria-current={isActive(pathname, item.href) ? "page" : undefined}
      className={cn(
        "flex h-12 items-center border-b border-line font-display text-base font-semibold",
        isActive(pathname, item.href) ? "text-fg" : "text-muted",
      )}
    >
      {item.label}
    </Link>
  </li>
);

export const SiteHeader = () => {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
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
                    "relative whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
                    isActive(pathname, item.href)
                      ? "text-fg after:absolute after:inset-x-3 after:-bottom-[14px] after:h-0.5 after:bg-fg"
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
          <ThemeToggle />
          <FavoritesLink />
          <AccountLinks className="hidden sm:inline-flex" />
          <ButtonLink href="/sistemini-sat/" size="sm" className="hidden md:inline-flex">
            Sistemini Sat
          </ButtonLink>
          <IconButton
            label={menuOpen ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={menuOpen}
            aria-controls="mobil-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="xl:hidden"
          >
            {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </IconButton>
        </div>
      </div>

      <div id="mobil-menu" hidden={!menuOpen} className="border-t border-line bg-canvas xl:hidden">
        <nav aria-label="Mobil menü" className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <ul className="flex flex-col">
            <MobileLink item={{ href: "/", label: "Ana Sayfa" }} pathname={pathname} />
            {nav.primary.map((item) => (
              <MobileLink key={item.href} item={item} pathname={pathname} />
            ))}
          </ul>
          <p className="eyebrow mt-5">Daha Fazla</p>
          <ul className="mt-1 flex flex-col">
            {nav.more.map((item) => (
              <MobileLink key={item.href} item={item} pathname={pathname} />
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 py-4">
            <ButtonLink href="/sistemini-sat/" className="w-full">
              Sistemini Sat
            </ButtonLink>
            <AccountLinks prominent className="flex-1" />
          </div>
        </nav>
      </div>
    </header>
  );
};
