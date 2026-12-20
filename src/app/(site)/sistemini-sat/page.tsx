import { Camera, Check, Cpu, FileText, Tag } from "lucide-react";
import type { Metadata } from "next";
import { SellCta } from "@/components/offers/sell-cta";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Sistemini sat: ikinci el bilgisayar ve parça alımı, Antalya",
  description: `Bilgisayar sistemini Kurozen Gear'a sun: parçaları, kullanım durumunu ve fotoğrafları gönder, teklifinin durumunu hesabından takip et. ${site.serviceArea} içi.`,
  path: "/sistemini-sat/",
});

const checklist = [
  { icon: Cpu, title: "Bileşenler", text: "İşlemci, ekran kartı, RAM, depolama" },
  { icon: FileText, title: "Kullanım Durumu", text: "Arızalar, kutu ve fatura" },
  { icon: Tag, title: "Beklediğin Fiyat", text: "Türk lirası olarak" },
  { icon: Camera, title: "Fotoğraflar", text: "1-10 net fotoğraf" },
];

export default function SellPage() {
  return (
    <Container>
      <PageHeader title="Bilgisayarını Kurozen Gear'a sun" />

      <div className="grid gap-12 py-12 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
        <section aria-labelledby="hazirla">
          <h2 id="hazirla" className="font-display text-2xl font-bold">
            Göndermeden Önce Hazırla
          </h2>
          <ul className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
            {checklist.map((item) => (
              <li key={item.title} className="bg-canvas p-4 sm:p-5">
                <item.icon className="size-5" strokeWidth={1.75} aria-hidden />
                <h3 className="mt-3 font-display text-sm font-bold sm:text-base">{item.title}</h3>
                <p className="mt-1 text-xs text-muted sm:text-sm">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <aside aria-labelledby="basla" className="lg:pt-12">
          <div className="rounded-2xl bg-surface p-6 sm:p-8">
            <h2 id="basla" className="font-display text-xl font-bold">
              Başlamaya Hazır Mısın?
            </h2>
            <ul className="mt-5 flex flex-col gap-3 text-sm text-muted">
              {["Teklif göndermek bir satış sözleşmesi değildir.", "Göndermeden önce özetini görürsün."].map((line) => (
                <li key={line} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <SellCta />
            </div>
          </div>
        </aside>
      </div>

    </Container>
  );
}
