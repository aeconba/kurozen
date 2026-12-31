import { MapPin } from "lucide-react";
import Link from "next/link";
import { InstagramIcon } from "@/components/icons";
import { legalDocs } from "@/content/legal-index";
import { serverMode } from "@/lib/api";
import { categoryGroups } from "@/lib/labels";
import { seoCategory } from "@/lib/seo-pages";
import { site } from "@/lib/site-config";
import { versionLabel } from "@/lib/version";
import { Logo } from "./brand";
import { FooterGroup } from "./footer-group";
import { GoogleReviewLink } from "./google-review-link";
import { titleCase } from "@/lib/title-case";


/** Landing pages linked from every page, so search engines find them. The rest link from each other. */
const FOOTER_CATEGORIES = ["hazir-sistem", "dizustu", "ekran-karti", "islemci", "anakart", "ram", "monitor"] as const;

const columns = [
  {
    title: "Alışveriş",
    links: [
      { href: "/ilanlar/", label: "Tüm İlanlar" },
      { href: "/butceye-gore/", label: "Bütçeye Göre" },
      ...categoryGroups
        .filter((group) => group.id !== "diger")
        .map((group) => ({ href: `/ilanlar/?grup=${group.id}`, label: titleCase(group.label) })),
      { href: "/birlikte-al/", label: "Birlikte Al" },
      { href: "/favoriler/", label: "Favorilerim" },
      { href: "/son-satilanlar/", label: "Son Satılanlar" },
    ],
  },
  {
    title: "Satış",
    links: [
      { href: "/sistemini-sat/", label: "Sistemini Sat" },
      { href: "/takas/", label: "PC Takas" },
      { href: "/parca-talebi/", label: "Parça Talebi Bırak" },
      { href: "/pc-toplama/", label: "PC Toplama Sihirbazı" },
      { href: "/sistemini-yukselt/", label: "Sistemini Yükselt" },
      { href: "/sistem-topla/", label: "Bana Sistem Topla" },
      { href: "/#nasil-isler", label: "Nasıl İşler?" },
      { href: "/#sss", label: "Sık Sorulan Sorular" },
    ],
  },
  {
    title: "İkinci El",
    links: FOOTER_CATEGORIES.map((category) => {
      const page = seoCategory(category)!;
      return { href: `/ikinci-el/${category}/`, label: titleCase(page.heading.replace(/^İkinci el /, "")) };
    }),
  },
  {
    title: "Hesap",
    links: [
      { href: "/giris/", label: "Giriş Yap" },
      { href: "/kayit/", label: "Kayıt Ol" },
      { href: "/hesabim/", label: "Tekliflerim" },
      { href: "/hesabim/#parca-taleplerim", label: "Parça Taleplerim" },
      { href: "/hesabim/#sistem-taleplerim", label: "Sistem Taleplerim" },
    ],
  },
  {
    title: "Kurumsal",
    links: [
      { href: "/hakkimizda/", label: "Hakkımızda" },
      ...(serverMode ? [{ href: "/blog/", label: "Blog" }, { href: "/haberler/", label: "KurozenNews" }] : []),
      { href: "/garanti/", label: "Garanti" },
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
    {/* Brand and menus */}
    <div className="mx-auto grid max-w-7xl gap-12 px-4 pt-14 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8">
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
            className="inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-fg"
          >
            <InstagramIcon className="size-4" />
            @{site.instagram.handle}
            <span className="sr-only">(Instagram, yeni sekmede açılır)</span>
          </a>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted">
            <MapPin className="size-4" aria-hidden />
            Yalnızca {site.serviceArea} içi
          </span>
          <GoogleReviewLink muted />
        </div>
      </div>

      <div className="border-t border-line sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 sm:border-0 lg:col-span-8 xl:grid-cols-5">
        {columns.map((column) => (
          <FooterGroup key={column.title} title={column.title}>
            {column.links.map((link) => (
              <li key={link.label}>
                <Link href={link.href} className="text-muted transition-colors hover:text-fg">
                  {link.label}
                </Link>
              </li>
            ))}
          </FooterGroup>
        ))}
      </div>
    </div>

    {/* Legal */}
    <div className="border-line sm:border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 pb-10 sm:px-6 sm:py-10 lg:grid-cols-12 lg:px-8">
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
        <FooterGroup
          title="Yasal"
          className="max-sm:order-first lg:col-span-8"
          listClassName="flex-col sm:grid sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-3"
        >
          {legalDocs.map((doc) => (
            <li key={doc.slug}>
              <Link href={`/yasal/${doc.slug}/`} className="text-muted transition-colors hover:text-fg">
                {titleCase(doc.title)}
              </Link>
            </li>
          ))}
        </FooterGroup>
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
