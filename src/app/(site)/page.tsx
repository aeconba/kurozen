import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ClipboardList,
  FileSearch,
  MapPin,
  MessageSquareText,
  Send,
  Store,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/brand";
import { BuildPromo } from "@/components/builds/build-promo";
import { CategoryLinks } from "@/components/listings/category-tiles";
import { FeaturedListings } from "@/components/listings/featured-listings";
import { RecentlyViewed } from "@/components/listings/recently-viewed";
import { BuyerReviews } from "@/components/reviews/buyer-reviews";
import { Container, SectionHeader } from "@/components/section";
import { OfferStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { JsonLd, organizationLd } from "@/components/seo/json-ld";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";
import { faqs } from "@/content/faq";

export const metadata: Metadata = {
  ...pageMeta({
    title: "İkinci el PC sistemleri ve parçaları, Antalya",
    description: `Kurozen Gear, ${site.serviceArea}'da ikinci el bilgisayar, ekran kartı ve PC parçası alır, satar ve takas eder. Hazır sistemler, bana sistem topla ve kontrol raporlu ilanlar.`,
    path: "/",
  }),
  title: { absolute: "Kurozen Gear · İkinci El PC Sistemleri ve Parçaları, Antalya" },
};

const services = [
  {
    icon: Send,
    title: "Sistemini Bize Sun",
    text: "Bilgisayarının parçalarını, kullanım durumunu ve beklediğin fiyatı fotoğraflarıyla birlikte gönder.",
  },
  {
    icon: FileSearch,
    title: "Bilgilerini İnceleyelim",
    text: "Gönderdiğin bilgileri ve fotoğrafları inceleriz. Eksik bir şey olursa ek bilgiyi hesabın üzerinden isteriz.",
  },
  {
    icon: Store,
    title: "Kurozen İlanları",
    text: "Kurozen Gear'ın sattığı sistem ve parçalar İlanlar sayfasında. Beğendiğin ilan için ilgini bildir ya da Instagram'dan yaz.",
  },
];

const steps = [
  {
    icon: Camera,
    title: "Sistemini Anlat, Fotoğrafları Ekle",
    text: "Parçaları, kullanım durumunu, varsa arızaları ve beklediğin fiyatı yaz. Fotoğraf rehberi neyi çekeceğini gösterir; göndermeden önce özetini görürsün.",
  },
  {
    icon: FileSearch,
    title: "İnceleyip Fiyat Teklifi Verelim",
    text: "Bilgileri ve fotoğrafları inceleriz. Eksik bir şey olursa ek bilgi isteriz, sonra fiyat teklifimizi iletiriz.",
  },
  {
    icon: ClipboardList,
    title: "Teklifini Takip Et, Karar Ver",
    text: "Durumu Hesabım'da ya da takip bağlantında görürsün. Fiyat teklifimizi kabul edip etmemek senin kararın.",
  },
];

const principles = [
  {
    icon: Wallet,
    title: "Site Üzerinden Ödeme Alınmaz",
    text: "Sitede sepet ya da kartla ödeme yok. Ödeme ve teslim ayrıntıları satıştan önce seninle birlikte belirlenir.",
  },
  {
    icon: MapPin,
    title: "Şimdilik Yalnızca Antalya",
    text: "Alım ve satışlar Antalya içinde yapılır. Fiziksel mağazamız henüz yok; site ve Instagram üzerinden ilerliyoruz.",
  },
  {
    icon: BadgeCheck,
    title: "Her Adım Hesabında Görünür",
    text: "Teklifinin hangi aşamada olduğunu ve sana yazılan notları hesabından görürsün.",
  },
  {
    icon: MessageSquareText,
    title: "Verilerin için Açık Metin",
    text: "Hangi bilgileri neden istediğimizi KVKK aydınlatma metninde yazıyoruz.",
  },
];

const heroFacts = [
  { icon: MapPin, label: `${site.serviceArea} içi alım ve satış` },
  { icon: Wallet, label: "Sitede ödeme alınmaz" },
  { icon: ClipboardList, label: "Teklifin hesabında takip edilir" },
];

/** Always dark, whatever the theme: the brand's black field with the white mark and the slogan. */
const Hero = () => (
  <section aria-labelledby="hero-baslik" className="dark border-b border-line bg-canvas text-fg">
    <Container className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.45fr_1fr] lg:gap-16 lg:py-28">
      <div className="animate-[rise-in_500ms_var(--ease-out-soft)_both]">
        <p className="eyebrow">{site.serviceArea} · İkinci el PC ve parça</p>
        <h1
          id="hero-baslik"
          className="mt-6 font-display text-[2.75rem] font-extrabold uppercase leading-[0.98] tracking-tight sm:text-6xl lg:text-[3.5rem] xl:text-[4rem]"
        >
          Sistemini Sat.
          <br />
          <span className="text-subtle">Parçanı Bul.</span>
        </h1>
        <p className="mt-7 max-w-lg text-lg leading-relaxed text-muted">
          Kurozen Gear, {site.serviceArea}&rsquo;da ikinci el bilgisayar sistemleri ve parçaları alıp satar. Sistemini
          bilgileri ve fotoğraflarıyla gönder, inceleyelim; ya da yayındaki ilanlara göz at.
        </p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/sistemini-sat/" size="lg">
            Sistemini Sat
            <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/ilanlar/" size="lg" variant="secondary">
            İlanları Keşfet
          </ButtonLink>
        </div>
      </div>
      <figure className="flex animate-[rise-in_600ms_var(--ease-out-soft)_120ms_both] flex-col items-center gap-6 border-line py-4 sm:gap-8 lg:border-l lg:py-10 lg:pl-16">
        <Mark tone="white" className="w-[52%] max-w-[300px] sm:w-[40%] lg:w-[78%]" />
        <figcaption className="text-center font-display text-2xl font-normal sm:text-3xl">{site.slogan}</figcaption>
      </figure>
    </Container>
    <div className="border-t border-line">
      <Container>
        <ul className="grid divide-y divide-line text-sm text-muted sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {heroFacts.map((fact) => (
            <li key={fact.label} className="flex items-center gap-3 py-4 sm:justify-center sm:px-4 sm:first:justify-start sm:first:pl-0 sm:last:justify-end sm:last:pr-0">
              <fact.icon className="size-4 shrink-0 text-fg" aria-hidden />
              {fact.label}
            </li>
          ))}
        </ul>
      </Container>
    </div>
  </section>
);

/** One-tap shortcuts into the listings, each a ready-made filter of /ilanlar/. */
const quickFilters = [
  { label: "Hazır Sistemler", href: "/ilanlar/?kategori=hazir-sistem" },
  { label: "Ekran Kartları", href: "/ilanlar/?kategori=ekran-karti" },
  { label: "İşlemciler", href: "/ilanlar/?kategori=islemci" },
  { label: "Dizüstü", href: "/ilanlar/?kategori=dizustu" },
  { label: "Telefonlar", href: "/ilanlar/?kategori=telefon" },
  { label: "Raporlu İlanlar", href: "/ilanlar/?ozellik=raporlu" },
  { label: "Hemen Teslim", href: "/ilanlar/?stok=hemen" },
  { label: "15.000 TL Altı", href: "/ilanlar/?max=15000" },
];

const QuickFilters = () => (
  <nav aria-label="Hızlı filtreler" className="border-b border-line">
    <Container>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {quickFilters.map((chip) => (
          <li key={chip.href} className="shrink-0">
            <Link
              href={chip.href}
              className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm font-medium text-muted transition-colors duration-150 hover:border-line-strong hover:text-fg"
            >
              {chip.label}
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  </nav>
);

export default function HomePage() {
  return (
    <>
      <JsonLd data={organizationLd()} />
      <Hero />
      <QuickFilters />

      <section aria-labelledby="one-cikanlar" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
            eyebrow="İlanlar"
            title="Öne çıkan ilanlar"
            id="one-cikanlar"
            action={
              <Link
                href="/ilanlar/"
                className="inline-flex items-center gap-2 font-display text-sm font-semibold underline-offset-4 hover:underline"
              >
                Tüm ilanlar
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            }
          />
          <div className="mt-10">
            <FeaturedListings />
          </div>
          <nav aria-label="Kategoriler" className="mt-12">
            <CategoryLinks />
          </nav>
          <RecentlyViewed className="mt-16" />
        </Container>
      </section>

      <section aria-labelledby="hizmetler" className="py-12 sm:py-16">
        <Container>
          <SectionHeader eyebrow="Ne yapıyoruz" title="İkinci el donanım için iki yol" id="hizmetler">
            Elindeki sistemi bize sunabilir ya da Kurozen Gear&rsquo;ın yayınladığı ilanlardan alışveriş yapabilirsin.
          </SectionHeader>
          <ul className="mt-12 grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3">
            {services.map((service) => (
              <li key={service.title} className="flex flex-col bg-canvas p-7 sm:p-8">
                <service.icon className="size-6" strokeWidth={1.75} aria-hidden />
                <h3 className="mt-6 font-display text-lg font-bold">{service.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{service.text}</p>
              </li>
            ))}
          </ul>
          <BuildPromo
            className="mt-4"
            title="Ne alacağını bilmiyor musun?"
            text="Bütçeni ve ne için kullanacağını söyle, eldeki ilanlardan sana uygun bir sistem önerelim. Almak zorunda değilsin."
          />
        </Container>
      </section>

      <section id="nasil-isler" aria-labelledby="surec" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
            eyebrow="Nasıl işler"
            title="Üç adımda teklif"
            id="surec"
            action={
              <ButtonLink href="/sistemini-sat/" variant="secondary">
                Teklif oluştur
              </ButtonLink>
            }
          />
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {steps.map((step, index) => (
              <li key={step.title} className="relative">
                <div className="flex items-center gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-inverse font-display text-sm font-bold text-inverse-fg tabular-nums">
                    {index + 1}
                  </span>
                  <span aria-hidden className="hidden h-px flex-1 bg-line-strong md:block" />
                </div>
                <h3 className="mt-5 flex items-center gap-2 font-display text-lg font-bold">
                  <step.icon className="size-5 text-subtle" aria-hidden />
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium">Teklifin şu durumlardan birinde görünür:</p>
            <ul className="flex flex-wrap gap-2">
              <li>
                <OfferStatusBadge status="inceleniyor" />
              </li>
              <li>
                <OfferStatusBadge status="bilgi-bekleniyor" />
              </li>
              <li>
                <OfferStatusBadge status="teklif-verildi" />
              </li>
              <li>
                <OfferStatusBadge status="kabul-edildi" />
              </li>
              <li>
                <OfferStatusBadge status="reddedildi" />
              </li>
            </ul>
          </div>
        </Container>
      </section>

      <section aria-labelledby="acik-kurallar" className="py-12 sm:py-16">
        <Container>
          <SectionHeader eyebrow="Güven ve açıklık" title="Nasıl çalıştığımızı açıkça yazıyoruz" id="acik-kurallar" />
          <ul className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {principles.map((item) => (
              <li key={item.title} className="flex gap-5">
                <item.icon className="mt-1 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <div>
                  <h3 className="font-display text-base font-bold">{item.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Container>
        <BuyerReviews className="py-12 sm:py-16" />
      </Container>

      <section id="sss" aria-labelledby="sss-baslik" className="py-12 sm:py-16">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <SectionHeader eyebrow="Sık sorulan sorular" title="Merak edilenler" id="sss-baslik" />
            <p className="mt-6 text-[15px] leading-relaxed text-muted">
              Cevabını bulamadığın bir soru için{" "}
              <Link href="/iletisim/" className="font-medium text-fg underline underline-offset-4">
                iletişim sayfasına
              </Link>{" "}
              göz at.
            </p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {faqs.map((faq) => (
              <details key={faq.q} className="group py-1">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 font-display text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span
                    aria-hidden
                    className="relative size-4 shrink-0 before:absolute before:left-0 before:top-1/2 before:h-px before:w-4 before:bg-fg after:absolute after:left-1/2 after:top-0 after:h-4 after:w-px after:bg-fg after:transition-transform group-open:after:scale-y-0"
                  />
                </summary>
                <p className="pb-5 pr-10 text-[15px] leading-relaxed text-muted">{faq.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>

    </>
  );
}
