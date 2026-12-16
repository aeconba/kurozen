import type { Metadata } from "next";
import { DemoBar } from "@/components/demo-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Container } from "@/components/section";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Sayfa Bulunamadı",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <DemoBar />
      <SiteHeader />
      <main id="icerik" tabIndex={-1} className="outline-none">
        <Container className="flex flex-col items-start py-24 sm:py-32">
          <p className="eyebrow">404</p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Bu Sayfayı Bulamadık</h1>
          <p className="mt-4 max-w-lg text-muted">
            Aradığın sayfa taşınmış ya da kaldırılmış olabilir. İlan arıyorsan ilanlar sayfasından devam edebilirsin.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/">Ana sayfaya dön</ButtonLink>
            <ButtonLink href="/ilanlar/" variant="secondary">
              İlanlara göz at
            </ButtonLink>
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
