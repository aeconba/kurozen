import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingDetail } from "@/components/listings/listing-detail";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

/*
 * Statik çıktıda ilanlar tarayıcıda tutulduğu için detay sayfası tek bir
 * sayfadır ve ilanı ?id= parametresiyle okur. Canlıda her ilan için
 * sunucuda ayrı sayfa (/ilan/[slug]) üretmek SEO için daha iyi olur.
 */
export const metadata: Metadata = pageMeta({
  title: "İlan",
  description: "Kurozen Gear ilan ayrıntıları: fotoğraflar, teknik özellikler ve fiyat.",
  path: "/ilan/",
});

export default function ListingPage() {
  return (
    // The listing is read in the browser; keeping a screen of room stops the footer from jumping when it arrives.
    <Container className="min-h-svh">
      <Suspense fallback={<LoadingBlock label="İlan yükleniyor" />}>
        <ListingDetail />
      </Suspense>
    </Container>
  );
}
