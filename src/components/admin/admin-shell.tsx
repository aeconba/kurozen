"use client";

import { ExternalLink, Inbox, LayoutDashboard, LogOut, MessageSquareHeart, PackageSearch, PackageOpen, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { enterAdminDemo, leaveAdminDemo, useAdminDemo, useDb, useHydrated } from "@/lib/client-store";
import { Logo } from "../brand";
import { ThemeToggle } from "../theme-toggle";
import { Badge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { LoadingBlock } from "../ui/states";

const AdminGate = () => (
  <div className="flex min-h-dvh items-center justify-center px-4 py-16">
    <div className="w-full max-w-lg rounded-2xl border border-line p-6 sm:p-10">
      <Logo className="h-8" />
      <h1 className="mt-8 font-display text-2xl font-bold">Yönetim paneli (demo)</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Bu panelde teklifleri inceleyebilir, durumlarını değiştirebilir ve ilan yayınlayabilirsin. Demo sürümünde gerçek bir
        yönetici girişi yoktur.
      </p>
      <div className="mt-6 flex gap-3 rounded-xl bg-warn-soft p-4 text-sm leading-relaxed text-warn">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          Bu ekran güvenli değildir: erişim kontrolü yalnızca tarayıcıda yapılır ve tüm veriler bu tarayıcıda saklanır.
          Canlı kullanımda yönetici girişi ve yetkilendirme sunucu tarafında uygulanmalıdır.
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
  </div>
);

const useCounts = () => {
  const db = useDb();
  if (!db) return null;
  return {
    offers: db.offers.filter((offer) => offer.status === "inceleniyor").length,
    interests: db.interests.filter((interest) => !interest.handled).length,
    requests: db.requests.filter((request) => !request.handled).length,
  };
};

const navItems = [
  { href: "/yonetim/", label: "Genel bakış", icon: LayoutDashboard, exact: true },
  { href: "/yonetim/teklifler/", label: "Teklifler", icon: Inbox, also: "/yonetim/teklif/" },
  { href: "/yonetim/ilanlar/", label: "İlanlar", icon: PackageOpen, also: "/yonetim/ilan/" },
  { href: "/yonetim/ilgi/", label: "İlgi bildirimleri", icon: MessageSquareHeart },
  { href: "/yonetim/talepler/", label: "Parça talepleri", icon: PackageSearch },
] as const;

export const AdminShell = ({ children }: { children: ReactNode }) => {
  const hydrated = useHydrated();
  const admin = useAdminDemo();
  const pathname = usePathname();
  const counts = useCounts();

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24">
        <LoadingBlock rows={2} />
      </div>
    );
  }
  if (!admin) return <AdminGate />;

  const active = (item: (typeof navItems)[number]) =>
    "exact" in item ? pathname === item.href : pathname.startsWith(item.href) || ("also" in item && pathname.startsWith(item.also));

  const badgeFor = (href: string) =>
    href === "/yonetim/teklifler/" ? counts?.offers : href === "/yonetim/ilgi/" ? counts?.interests : href === "/yonetim/talepler/" ? counts?.requests : undefined;

  return (
    <div className="min-h-dvh">
      <div className="bg-warn-soft text-warn">
        <p className="mx-auto max-w-[1400px] px-4 py-2 text-xs sm:px-6">
          <span className="font-semibold">Demo yönetim paneli.</span> Erişim kontrolü yok, veriler yalnızca bu tarayıcıda.
          Canlıda sunucu tarafı yetkilendirme gerekir.
        </p>
      </div>
      <header className="sticky top-0 z-30 border-b border-line bg-canvas">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
          <Link href="/yonetim/" aria-label="Yönetim paneli ana sayfa" className="flex items-center gap-3">
            <Logo className="h-6" alt="" />
          </Link>
          <Badge tone="outline">Yönetim · Demo</Badge>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <ButtonLink href="/" variant="ghost" size="sm" className="hidden sm:inline-flex">
              <ExternalLink className="size-4" aria-hidden />
              Siteye dön
            </ButtonLink>
            <IconButton label="Demo oturumunu kapat" onClick={leaveAdminDemo}>
              <LogOut className="size-5" aria-hidden />
            </IconButton>
          </div>
        </div>
        <nav aria-label="Yönetim menüsü" className="border-t border-line lg:hidden">
          <ul className="mx-auto flex max-w-[1400px] gap-1 overflow-x-auto px-3 py-2">
            {navItems.map((item) => (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={active(item) ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                    active(item) ? "bg-inverse text-inverse-fg" : "text-muted hover:bg-raised hover:text-fg",
                  )}
                >
                  {item.label}
                  {Boolean(badgeFor(item.href)) && <span className="tabular-nums opacity-80">{badgeFor(item.href)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="mx-auto grid max-w-[1400px] lg:grid-cols-[232px_1fr]">
        <nav aria-label="Yönetim menüsü" className="hidden border-r border-line lg:block">
          <ul className="sticky top-14 flex flex-col gap-1 p-4">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active(item) ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                    active(item) ? "bg-inverse text-inverse-fg" : "text-muted hover:bg-raised hover:text-fg",
                  )}
                >
                  <item.icon className="size-4" aria-hidden />
                  {item.label}
                  {Boolean(badgeFor(item.href)) && (
                    <span className="ml-auto rounded-full bg-canvas/20 px-2 text-xs tabular-nums">{badgeFor(item.href)}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main id="icerik" tabIndex={-1} className="min-w-0 px-4 py-8 outline-none sm:px-6 lg:px-10">
          {children}
        </main>
      </div>
    </div>
  );
};

export const AdminPageHeader = ({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) => (
  <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
  </div>
);
