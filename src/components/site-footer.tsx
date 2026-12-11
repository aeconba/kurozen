import Link from "next/link";
import { InstagramIcon } from "@/components/icons";
import { legalDocs } from "@/content/legal-index";
import { site } from "@/lib/site-config";
import { versionLabel } from "@/lib/version";
import { Logo } from "./brand";
import { BusinessField } from "./ui/states";

const columns = [
  {
    title: "Site",
    links: [
      { href: "/ilanlar/", label: "İlanlar" },
      { href: "/sistemini-sat/", label: "Sistemini sat" },
      { href: "/parca-talebi/", label: "Bu parçayı arıyorum" },
      { href: "/#nasil-isler", label: "Nasıl işler" },
      { href: "/#sss", label: "Sık sorulan sorular" },
      { href: "/hakkimizda/", label: "Hakkımızda" },
    ],
  },
  {
    title: "Hesap",
    links: [
      { href: "/giris/", label: "Giriş yap" },
      { href: "/hesabim/", label: "Tekliflerim" },
      { href: "/favoriler/", label: "Favorilerim" },
      { href: "/demo-hakkinda/", label: "Demo hakkında" },
      { href: "/yonetim/", label: "Yönetim paneli (demo)" },
    ],
  },
];

export const SiteFooter = () => (
  <footer className="mt-24 border-t border-line bg-surface">
    <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-12 lg:px-8">
      <div className="lg:col-span-4">
        <Logo kind="horizontal" className="h-8" />
        <p className="mt-6 font-display text-xl font-extrabold tracking-tight text-fg">{site.slogan}</p>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
          {site.serviceArea} içinde ikinci el bilgisayar sistemleri ve donanım parçaları. Sistemini bilgileriyle gönder ya
          da yayındaki ilanlara göz at.
        </p>
        <a
          href={site.instagram.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-fg underline-offset-4 hover:underline"
        >
          <InstagramIcon className="size-4" />@{site.instagram.handle}
          <span className="sr-only">(yeni sekmede açılır)</span>
        </a>
      </div>

      {columns.map((column) => (
        <nav key={column.title} aria-label={column.title} className="lg:col-span-2">
          <h2 className="eyebrow">{column.title}</h2>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            {column.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-muted transition-colors hover:text-fg">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}

      <nav aria-label="Yasal" className="lg:col-span-4">
        <h2 className="eyebrow">Yasal</h2>
        <ul className="mt-4 grid gap-2.5 text-sm sm:grid-cols-2 lg:grid-cols-1">
          {legalDocs.map((doc) => (
            <li key={doc.slug}>
              <Link href={`/yasal/${doc.slug}/`} className="text-muted transition-colors hover:text-fg">
                {doc.title}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/iletisim/#isletme-bilgileri" className="text-muted transition-colors hover:text-fg">
              İletişim ve işletme bilgileri
            </Link>
          </li>
        </ul>
      </nav>
    </div>

    <div className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-subtle sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p>
          © {new Date().getFullYear()} Kurozen Gear · <BusinessField field="legalName" label="İşletme unvanı" /> ·{" "}
          <BusinessField field="address" label="Adres" />
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Bu site bir demo sürümüdür. İlanlar ve teklifler örnektir.</span>
          <Link
            href="/demo-hakkinda/"
            title="Demo derlemesinin sürümü. Üretim ya da güvenlik garantisi anlamına gelmez."
            className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-subtle transition-colors hover:text-fg"
          >
            {versionLabel}
          </Link>
        </p>
      </div>
    </div>
  </footer>
);
