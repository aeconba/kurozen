"use client";

import { Heart, LogIn, Menu, User, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useFavorites, useSession } from "@/lib/client-store";
import { nav } from "@/lib/site-config";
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
      <ButtonLink href="/kayit/" variant="secondary" size={prominent ? "md" : "sm"} className={className}>
        <UserPlus className="size-4" aria-hidden />
        Kayıt ol
      </ButtonLink>
    </>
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

        <nav aria-label="Ana menü" className="ml-6 hidden lg:block">
          <ul className="flex items-center gap-1">
            {nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={cn(
                    "relative rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
                    isActive(pathname, item.href)
                      ? "text-fg after:absolute after:inset-x-3 after:-bottom-[14px] after:h-0.5 after:bg-fg"
                      : "text-muted hover:text-fg",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <FavoritesLink />
          <AccountLinks className="hidden sm:inline-flex" />
          <ButtonLink href="/sistemini-sat/" size="sm" className="hidden md:inline-flex">
            Sistemini sat
          </ButtonLink>
          <IconButton
            label={menuOpen ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={menuOpen}
            aria-controls="mobil-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="lg:hidden"
          >
            {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </IconButton>
        </div>
      </div>

      <div id="mobil-menu" hidden={!menuOpen} className="border-t border-line bg-canvas lg:hidden">
        <nav aria-label="Mobil menü" className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <ul className="flex flex-col">
            {nav.map((item) => (
              <li key={item.href}>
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
            ))}
            <li>
              <Link
                href="/sistem-topla/"
                aria-current={isActive(pathname, "/sistem-topla/") ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center border-b border-line font-display text-base font-semibold",
                  isActive(pathname, "/sistem-topla/") ? "text-fg" : "text-muted",
                )}
              >
                Bana sistem topla
              </Link>
            </li>
          </ul>
          <div className="flex flex-wrap gap-2 py-4">
            <ButtonLink href="/sistemini-sat/" className="w-full">
              Sistemini sat
            </ButtonLink>
            <AccountLinks prominent className="flex-1" />
          </div>
        </nav>
      </div>
    </header>
  );
};
