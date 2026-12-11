import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ClipboardList,
  FileSearch,
  MapPin,
  MessageSquareText,
  Phone,
  Send,
  Store,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InstagramIcon } from "@/components/icons";
import { Logo } from "@/components/brand";
import { CategoryLinks } from "@/components/listings/category-tiles";
import { FeaturedListings } from "@/components/listings/featured-listings";
import { Container, SectionHeader } from "@/components/section";
import { OfferStatusBadge } from "@/components/ui/badge";
import { ButtonAnchor, ButtonLink } from "@/components/ui/button";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";
import { faqs } from "@/content/faq";

export const metadata: Metadata = {
  ...pageMeta({
    title: "İkinci el PC sistemleri ve parçaları, Antalya",
    description: site.description,
    path: "/",
  }),
  title: { absolute: "Kurozen Gear · İkinci el PC sistemleri ve parçaları, Antalya" },
};

const services = [
  {
    icon: Send,
    title: "Sistemini bize sun",
    text: "Bilgisayarının parçalarını, kullanım durumunu ve beklediğin fiyatı fotoğraflarıyla birlikte gönder.",
  },
  {
    icon: FileSearch,
    title: "Bilgilerini inceleyelim",
    text: "Gönderdiğin bilgileri ve fotoğrafları inceleriz. Eksik bir şey olursa ek bilgiyi hesabın üzerinden isteriz.",
  },
  {
    icon: Store,
    title: "Kurozen ilanları",
    text: "Kurozen Gear'ın sattığı sistem ve parçalar İlanlar sayfasında. Beğendiğin ilan için ilgini bildir ya da Instagram'dan yaz.",
  },
];

const steps = [
  {
    icon: Phone,
    title: "Telefonunla giriş yap",
    text: "Şifre yok. Numarana gelen tek kullanımlık kodla giriş yaparsın.",
  },
  {
    icon: Camera,
    title: "Sistemini anlat, fotoğrafları ekle",
    text: "Parçaları, kullanım durumunu, varsa arızaları ve beklediğin fiyatı yaz. Göndermeden önce özetini görürsün.",
  },
  {
    icon: ClipboardList,
    title: "Teklifini takip et",
    text: "Teklifinin durumu hesabında güncellenir. Ek bilgi istenirse aynı sayfadan yanıt verirsin.",
  },
];

const principles = [
  {
    icon: Wallet,
    title: "Site üzerinden ödeme alınmaz",
    text: "Sitede sepet ya da kartla ödeme yok. Ödeme ve teslim ayrıntıları satıştan önce seninle birlikte belirlenir.",
  },
  {
    icon: MapPin,
    title: "Şimdilik yalnızca Antalya",
    text: "Alım ve satışlar Antalya içinde yapılır. Fiziksel mağazamız henüz yok; site ve Instagram üzerinden ilerliyoruz.",
  },
  {
    icon: BadgeCheck,
    title: "Her adım hesabında görünür",
    text: "Teklifinin hangi aşamada olduğunu ve sana yazılan notları hesabından görürsün.",
  },
  {
    icon: MessageSquareText,
    title: "Verilerin için açık metin",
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
          Sistemini sat.
          <br />
          <span className="text-subtle">Parçanı bul.</span>
        </h1>
        <p className="mt-7 max-w-lg text-lg leading-relaxed text-muted">
          Kurozen Gear, {site.serviceArea}&rsquo;da ikinci el bilgisayar sistemleri ve parçaları alıp satar. Sistemini
          bilgileri ve fotoğraflarıyla gönder, inceleyelim; ya da yayındaki ilanlara göz at.
        </p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/sistemini-sat/" size="lg">
            Sistemini sat
            <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/ilanlar/" size="lg" variant="secondary">
            İlanları keşfet
          </ButtonLink>
        </div>
      </div>
      <figure className="flex animate-[rise-in_600ms_var(--ease-out-soft)_120ms_both] flex-col items-center gap-6 border-line py-4 sm:gap-8 lg:border-l lg:py-10 lg:pl-16">
        <Logo kind="mark" tone="white" alt="" className="w-[52%] max-w-[300px] sm:w-[40%] lg:w-[78%]" />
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

export default function HomePage() {
  return (
    <>
      <Hero />

      <section aria-labelledby="hizmetler" className="py-12 sm:py-16">
        <Container>
          <SectionHeader index="01" eyebrow="Ne yapıyoruz" title="İkinci el donanım için iki yol" id="hizmetler">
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
        </Container>
      </section>

      <section id="nasil-isler" aria-labelledby="surec" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
            index="02"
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
                    {String(index + 1).padStart(2, "0")}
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
                <OfferStatusBadge status="kabul-edildi" />
              </li>
              <li>
                <OfferStatusBadge status="reddedildi" />
              </li>
            </ul>
          </div>
        </Container>
      </section>

      <section aria-labelledby="one-cikanlar" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
            index="03"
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
          <nav aria-label="Kategoriler" className="mt-10">
            <CategoryLinks />
          </nav>
          <div className="mt-12">
            <FeaturedListings />
          </div>
        </Container>
      </section>

      <section aria-labelledby="acik-kurallar" className="py-12 sm:py-16">
        <Container>
          <SectionHeader index="04" eyebrow="Güven ve açıklık" title="Nasıl çalıştığımızı açıkça yazıyoruz" id="acik-kurallar" />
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

      <section id="sss" aria-labelledby="sss-baslik" className="py-12 sm:py-16">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <SectionHeader index="05" eyebrow="Sık sorulan sorular" title="Merak edilenler" id="sss-baslik" />
            <p className="mt-6 text-[15px] leading-relaxed text-muted">
              Burada cevabını bulamadığın bir soru varsa Instagram&rsquo;dan yazabilirsin.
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

      <section aria-labelledby="iletisim-cta" className="pt-8">
        <Container>
          <div className="flex flex-col gap-8 rounded-2xl bg-inverse px-6 py-10 text-inverse-fg sm:px-12 sm:py-14 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 id="iletisim-cta" className="font-display text-2xl font-bold sm:text-3xl">
                Aklına takılan bir şey mi var?
              </h2>
              <p className="mt-3 leading-relaxed opacity-80">
                Instagram&rsquo;dan @{site.instagram.handle} hesabına yazabilir ya da iletişim sayfasına göz atabilirsin.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonAnchor href={site.instagram.dm} size="lg" variant="onInverse">
                <InstagramIcon className="size-4" />
                Instagram&rsquo;dan yaz
                <span className="sr-only">(yeni sekmede açılır)</span>
              </ButtonAnchor>
              <ButtonLink href="/iletisim/" size="lg" variant="onInverseOutline">
                İletişim
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
