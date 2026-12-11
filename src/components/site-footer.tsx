import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import Link from "next/link";
import { InstagramIcon } from "@/components/icons";
import { legalDocs } from "@/content/legal-index";
import { categoryLabel } from "@/lib/labels";
import { site } from "@/lib/site-config";
import { versionLabel } from "@/lib/version";
import { Logo } from "./brand";
import { ButtonLink } from "./ui/button";

/** Turkish title case for menu labels: every word capitalised, short conjunctions kept lower case. */
const lowerWords = new Set(["ve", "ile", "ya", "da", "de", "veya"]);
const titleCase = (text: string) =>
  text
    .split(" ")
    .map((word, index) =>
      index > 0 && lowerWords.has(word) ? word : word.charAt(0).toLocaleUpperCase("tr") + word.slice(1),
    )
    .join(" ");

const columns = [
  {
    title: "Alışveriş",
    links: [
      { href: "/ilanlar/", label: "Tüm İlanlar" },
      ...(["hazir-sistem", "ekran-karti", "islemci", "ram"] as const).map((category) => ({
        href: `/ilanlar/?kategori=${category}`,
        label: titleCase(categoryLabel[category]),
      })),
      { href: "/favoriler/", label: "Favorilerim" },
    ],
  },
  {
    title: "Satış",
    links: [
      { href: "/sistemini-sat/", label: "Sistemini Sat" },
      { href: "/parca-talebi/", label: "Parça Talebi Bırak" },
      { href: "/#nasil-isler", label: "Nasıl İşler?" },
      { href: "/#sss", label: "Sık Sorulan Sorular" },
    ],
  },
  {
    title: "Hesap",
    links: [
      { href: "/giris/", label: "Giriş Yap" },
      { href: "/hesabim/", label: "Tekliflerim" },
      { href: "/hesabim/", label: "Parça Taleplerim" },
    ],
  },
  {
    title: "Kurumsal",
    links: [
      { href: "/hakkimizda/", label: "Hakkımızda" },
      { href: "/iletisim/", label: "İletişim" },
      { href: "/iletisim/#isletme-bilgileri", label: "İşletme Bilgileri" },
    ],
  },
];

/** Only the business details that are actually filled in; nothing is shown as a placeholder here. */
const businessRows = [
  { label: "Ticari unvan", value: site.business.legalName },
  { label: "Adres", value: site.business.address },
  { label: "Vergi dairesi / no", value: site.business.taxOffice && site.business.taxNumber ? `${site.business.taxOffice} / ${site.business.taxNumber}` : null },
  { label: "MERSİS no", value: site.business.mersis },
  { label: "KEP", value: site.business.kep },
  { label: "E-posta", value: site.business.email },
  { label: "Telefon", value: site.business.phone },
].filter((row): row is { label: string; value: string } => Boolean(row.value));

export const SiteFooter = () => (
  <footer className="dark mt-24 bg-canvas text-fg">
    {/* Call to action band */}
    <div className="border-b border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Elindeki sistemi değerlendirelim.</p>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Parçalarını ve fotoğraflarını gönder, inceleyip teklifimizi hesabına yazalım. {site.serviceArea} içinde.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/sistemini-sat/" size="lg">
            Sistemini Sat
            <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/ilanlar/" size="lg" variant="secondary">
            İlanları Keşfet
          </ButtonLink>
        </div>
      </div>
    </div>

    {/* Brand and menus */}
    <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8">
      <div className="lg:col-span-4">
        <Logo size="lg" />
        <p className="mt-6 font-display text-xl font-normal">{site.slogan}</p>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
          İkinci el bilgisayar sistemleri ve donanım parçaları alır, satar. Sistemini bilgileriyle gönder ya da yayındaki
          ilanlara göz at.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={site.instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2.5 rounded-full border border-line-strong py-2 pl-2 pr-4 text-sm font-semibold transition-colors hover:border-fg"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-fg text-canvas">
              <InstagramIcon className="size-4" />
            </span>
            @{site.instagram.handle}
            <ArrowUpRight className="size-4 text-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
            <span className="sr-only">(yeni sekmede açılır)</span>
          </a>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted">
            <MapPin className="size-4" aria-hidden />
            Yalnızca {site.serviceArea} içi
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 lg:col-span-8">
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="eyebrow">{column.title}</h2>
            <ul className="mt-4 flex flex-col gap-3 text-sm">
              {column.links.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className="text-muted transition-colors hover:text-fg">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </div>

    {/* Legal */}
    <div className="border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Resmi Bilgiler</h2>
          <dl className="mt-4 flex flex-col gap-2 text-sm">
            {businessRows.map((row) => (
              <div key={row.label}>
                <dt className="text-xs text-subtle">{row.label}</dt>
                <dd className="mt-0.5 font-medium">{row.value}</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-subtle">Hizmet bölgesi</dt>
              <dd className="mt-0.5 font-medium">{site.serviceArea}</dd>
            </div>
          </dl>
        </div>
        <nav aria-label="Yasal" className="lg:col-span-8">
          <h2 className="eyebrow">Yasal</h2>
          <ul className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {legalDocs.map((doc) => (
              <li key={doc.slug}>
                <Link href={`/yasal/${doc.slug}/`} className="text-muted transition-colors hover:text-fg">
                  {titleCase(doc.title)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>

    <div className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-subtle sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p>
          © {new Date().getFullYear()} {site.business.legalName ?? site.name}. Tüm hakları saklıdır.
        </p>
        <p className="flex items-center gap-3">
          <span>{site.domain}</span>
          <span aria-hidden>·</span>
          <span className="font-mono tabular-nums">{versionLabel}</span>
        </p>
      </div>
    </div>
  </footer>
);
