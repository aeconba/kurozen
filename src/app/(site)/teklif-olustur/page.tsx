import type { Metadata } from "next";
import { Suspense } from "react";
import { NewOfferView } from "@/components/offers/new-offer-view";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Teklif oluştur",
  description: "Bilgisayar sistemin için Kurozen Gear'a teklif gönder.",
  path: "/teklif-olustur/",
  noindex: true,
});

export default function NewOfferPage() {
  return (
    <Container className="pb-8">
      <PageHeader eyebrow="Sistemini sat" title="Teklif oluştur">
        Sistemini anlat, fotoğrafları ekle. Göndermeden önce özetini göreceksin. Zorunlu olmayan alanlar &ldquo;isteğe
        bağlı&rdquo; olarak işaretli.
      </PageHeader>
      <div className="pt-10">
        {/* The form reads ?takas= ("Takasla yükselt" on a listing). */}
        <Suspense>
          <NewOfferView />
        </Suspense>
      </div>
    </Container>
  );
}
