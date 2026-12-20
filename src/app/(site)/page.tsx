import { ArrowRight, Camera, ClipboardList, FileSearch } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HomeHero } from "@/components/home/home-hero";
import { BuildPromo } from "@/components/builds/build-promo";
import { CategoryLinks } from "@/components/listings/category-tiles";
import { FeaturedListings } from "@/components/listings/featured-listings";
import { RecentlyViewed } from "@/components/listings/recently-viewed";
import { BuyerReviews } from "@/components/reviews/buyer-reviews";
import { Container, SectionHeader } from "@/components/section";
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

const steps = [
  { icon: Camera, title: "Sistemini Anlat", text: "Parçaları yaz, fotoğrafları ekle." },
  { icon: FileSearch, title: "Teklifimizi Al", text: "İnceleyip fiyat teklifimizi iletiriz." },
  { icon: ClipboardList, title: "Karar Ver", text: "Durumu Hesabım'dan takip et." },
];

export default function HomePage() {
  return (
    <>
      <JsonLd data={organizationLd()} />
      <HomeHero />

      <section aria-labelledby="one-cikanlar" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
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

      <Container>
        <BuildPromo title="Ne alacağını bilmiyor musun?" text="Bütçeni yaz, sana uygun sistemi önerelim." />
      </Container>

      <section id="nasil-isler" aria-labelledby="surec" className="py-12 sm:py-16">
        <Container>
          <SectionHeader
            title="Üç adımda teklif"
            id="surec"
            action={
              <ButtonLink href="/sistemini-sat/" variant="secondary">
                Teklif oluştur
              </ButtonLink>
            }
          />
          <ol className="mt-8 grid gap-3 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex items-center gap-4 rounded-xl border border-line p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-inverse font-display text-sm font-bold text-inverse-fg tabular-nums">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-display text-base font-bold">
                    <step.icon className="size-4 text-subtle" aria-hidden />
                    {step.title}
                  </h3>
                  <p className="mt-0.5 text-sm text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container>
        <BuyerReviews className="py-12 sm:py-16" />
      </Container>

      <section id="sss" aria-labelledby="sss-baslik" className="py-12 sm:py-16">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <SectionHeader title="Merak edilenler" id="sss-baslik" />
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
