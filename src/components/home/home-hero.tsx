"use client";

import { ArrowRight, ClipboardList, MapPin, Search, Wallet } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useDb } from "@/lib/client-store";
import { site } from "@/lib/site-config";
import { Mark } from "../brand";
import { ButtonLink } from "../ui/button";

const facts = [
  { icon: MapPin, label: `${site.serviceArea} içi alım ve satış` },
  { icon: Wallet, label: "Sitede ödeme alınmaz" },
  { icon: ClipboardList, label: "Teklifin hesabında takip edilir" },
];

const popular = [
  { label: "RTX 3060", q: "RTX 3060" },
  { label: "Ryzen 5", q: "Ryzen 5" },
  { label: "Oyun sistemi", q: "oyun" },
  { label: "iPhone", q: "iPhone" },
];

const shortcuts = [
  { href: "/pc-toplama/", title: "PC Sihirbazı", text: "Parça seç, uyumu ve tahmini FPS'i gör" },
  { href: "/butceye-gore/", title: "Bütçeye Göre", text: "Bütçene uyan hazır sistemler" },
  { href: "/sistemini-sat/", title: "Sistemini Sat", text: "Fotoğrafla gönder, teklifimizi al" },
  { href: "/sistem-topla/", title: "Bana Sistem Topla", text: "Bütçeni yaz, sistemi biz önerelim" },
];

/** Listings on sale right now, from the real data; nothing is shown until it is known. */
const LiveCount = () => {
  const db = useDb();
  const count = db?.listings.filter((listing) => listing.status === "yayinda").length ?? 0;
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs font-medium text-muted">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-ok" />
      </span>
      <span>
        <span className="font-semibold text-fg tabular-nums">{count}</span> ilan yayında
      </span>
    </span>
  );
};

/** Always dark, whatever the theme: the brand's black field with the white mark and the slogan. */
export const HomeHero = () => (
  <section aria-labelledby="hero-baslik" className="dark relative isolate overflow-hidden border-b border-line bg-canvas text-fg">
    {/* A faint grid and a soft light behind the mark; decoration only. */}
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 opacity-[0.35] [background-image:linear-gradient(to_right,rgb(255_255_255/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.06)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_70%_40%,black,transparent)]"
    />
    <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 -z-10 size-[42rem] rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.08),transparent)]" />

    <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.35fr_1fr] lg:gap-16 lg:px-8 lg:pb-14 lg:pt-20">
      <div className="animate-[rise-in_500ms_var(--ease-out-soft)_both]">
        <div className="flex flex-wrap items-center gap-3">
          <p className="eyebrow">{site.serviceArea} · İkinci el PC ve parça</p>
          <LiveCount />
        </div>
        <h1
          id="hero-baslik"
          className="mt-6 font-display text-[2.75rem] font-extrabold uppercase leading-[0.98] tracking-tight sm:text-6xl lg:text-[3.5rem] xl:text-[4.25rem]"
        >
          Sistemini Sat.
          <br />
          <span className="bg-gradient-to-r from-[#8a8a8e] to-[#d4d4d8] bg-clip-text text-transparent">Parçanı Bul.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
          Kurozen Gear, {site.serviceArea}&rsquo;da ikinci el bilgisayar sistemleri ve parçaları alıp satar. Aradığını bul, sistemini topla ya da elindekini
          bize sun.
        </p>

        <Form action="/ilanlar/" role="search" aria-label="İlanlarda ara" className="mt-8 max-w-xl">
          <div className="flex items-center gap-2 rounded-xl border border-line-strong bg-surface p-1.5 pl-4 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.8)] focus-within:border-fg">
            <Search className="size-5 shrink-0 text-subtle" aria-hidden />
            <label htmlFor="hero-ara" className="sr-only">
              Ne arıyorsun?
            </label>
            <input
              id="hero-ara"
              name="q"
              type="search"
              placeholder="Model ya da parça ara"
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-subtle focus:outline-none"
            />
            <button type="submit" className="h-11 shrink-0 rounded-lg bg-fg px-5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90">
              Ara
            </button>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-subtle">
            <span>Popüler:</span>
            {popular.map((item) => (
              <Link key={item.q} href={`/ilanlar/?q=${encodeURIComponent(item.q)}`} className="text-muted underline-offset-4 hover:text-fg hover:underline">
                {item.label}
              </Link>
            ))}
          </p>
        </Form>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/ilanlar/" size="lg">
            İlanları Keşfet
            <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/sistemini-sat/" size="lg" variant="secondary">
            Sistemini Sat
          </ButtonLink>
        </div>
      </div>

      <figure className="hidden animate-[rise-in_600ms_var(--ease-out-soft)_120ms_both] flex-col items-center gap-8 lg:flex">
        <Mark tone="white" className="w-[72%] max-w-[320px]" />
        <figcaption className="text-center font-display text-3xl font-normal">{site.slogan}</figcaption>
      </figure>
    </div>

    <div className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-6 lg:px-8 lg:pb-14">
      <nav aria-label="Kısayollar">
        <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
          {shortcuts.map((item, index) => (
            <li key={item.href} className="bg-canvas">
              <Link
                href={item.href}
                className="group relative flex h-full flex-col justify-between gap-6 p-4 transition-colors duration-200 hover:bg-surface/70 focus-visible:bg-surface/70 sm:p-6"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px origin-left scale-x-0 bg-fg transition-transform duration-300 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
                />
                <span aria-hidden className="font-mono text-xs tracking-wider text-subtle tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>
                  <span className="flex items-center gap-1.5 font-display text-[15px] font-bold sm:text-lg">
                    {item.title}
                    <ArrowRight
                      className="size-4 shrink-0 -translate-x-1 text-subtle opacity-0 transition-[transform,opacity] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none max-sm:hidden"
                      aria-hidden
                    />
                  </span>
                  <span className="mt-1.5 block text-xs leading-relaxed text-muted sm:text-sm">{item.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <ul className="mt-8 flex flex-col gap-3 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:flex-wrap sm:gap-x-8">
        {facts.map((fact) => (
          <li key={fact.label} className="flex items-center gap-2.5">
            <fact.icon className="size-4 shrink-0 text-fg" aria-hidden />
            {fact.label}
          </li>
        ))}
      </ul>
    </div>
  </section>
);
