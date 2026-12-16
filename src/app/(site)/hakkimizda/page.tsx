import { MapPin, Repeat2, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { BuyerReviews } from "@/components/reviews/buyer-reviews";
import { ButtonLink } from "@/components/ui/button";
import { Container, PageHeader } from "@/components/section";
import { Placeholder } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Hakkımızda",
  description: `Kurozen Gear, ${site.serviceArea}'da ikinci el bilgisayar sistemleri ve donanım parçaları alır, satar.`,
  path: "/hakkimizda/",
});

const facts = [
  {
    icon: Repeat2,
    title: "İkinci El Alım ve Satım",
    text: "Bireylerden bilgisayar sistemleri alıyor, mağazalardan ikinci el parçalar topluyor ve bunları sitede ve Instagram'da satışa sunuyoruz.",
  },
  {
    icon: MapPin,
    title: `Yalnızca ${site.serviceArea}`,
    text: `Alım ve satışlarımızı şimdilik yalnızca ${site.serviceArea} içinde yapıyoruz.`,
  },
  {
    icon: Store,
    title: "Fiziksel Mağaza Yok",
    text: "Şimdilik bir dükkânımız yok. İletişimi sitedeki formlar ve Instagram üzerinden yürütüyoruz; sitede online ödeme alınmıyor.",
  },
];

export default function AboutPage() {
  return (
    <Container>
      <PageHeader eyebrow="Hakkımızda" title="Kurozen Gear">
        İkinci el bilgisayar donanımını, nereden geldiği ve hangi durumda olduğu açıkça yazılmış biçimde alıp satıyoruz.
      </PageHeader>

      <div className="grid gap-12 py-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div className="flex items-center justify-center rounded-2xl bg-surface p-10 sm:p-16">
          <Logo size="xl" />
        </div>
        <div>
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {facts.map((fact) => (
              <li key={fact.title} className="flex gap-4 py-6">
                <fact.icon className="mt-1 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <div>
                  <h2 className="font-display text-lg font-bold">{fact.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{fact.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 rounded-xl border border-dashed border-line-strong p-5 text-sm text-muted">
            <p className="font-semibold text-fg">Hikâyemiz</p>
            <p className="mt-1.5">
              <Placeholder value={null} label="Kurucuların ve markanın hikâyesi, işletmeden gelecek metinle doldurulacak" />
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/ilanlar/">İlanlara göz at</ButtonLink>
            <ButtonLink href="/iletisim/" variant="secondary">
              İletişime geç
            </ButtonLink>
          </div>
          <p className="mt-6 text-sm text-subtle">
            Nasıl çalıştığımızı merak ediyorsan <Link href="/#nasil-isler" className="underline underline-offset-4 hover:text-fg">süreç adımlarına</Link> ve{" "}
            <Link href="/#sss" className="underline underline-offset-4 hover:text-fg">sık sorulan sorulara</Link> bakabilirsin.
          </p>
        </div>
      </div>
      <BuyerReviews className="pb-16" />
    </Container>
  );
}
