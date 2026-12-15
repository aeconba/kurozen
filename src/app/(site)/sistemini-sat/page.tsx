import { Camera, Check, Cpu, FileText, Tag } from "lucide-react";
import type { Metadata } from "next";
import { SellCta } from "@/components/offers/sell-cta";
import { Container, PageHeader, SectionHeader } from "@/components/section";
import { OfferStatusBadge } from "@/components/ui/badge";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Sistemini sat: ikinci el bilgisayar ve parça alımı, Antalya",
  description: `Bilgisayar sistemini Kurozen Gear'a sun: parçaları, kullanım durumunu ve fotoğrafları gönder, teklifinin durumunu hesabından takip et. ${site.serviceArea} içi.`,
  path: "/sistemini-sat/",
});

const checklist = [
  { icon: Cpu, title: "Bileşen bilgileri", text: "İşlemci, ekran kartı, RAM ve depolama zorunlu; anakart, güç kaynağı ve kasa bilgisi varsa eklenir." },
  { icon: FileText, title: "Kullanım durumu", text: "Ne kadar ve nasıl kullanıldığı, varsa bilinen arızalar, kutu ve fatura bilgisi." },
  { icon: Tag, title: "Beklediğin fiyat", text: "Sistemin için beklediğin tutar, Türk lirası olarak." },
  { icon: Camera, title: "Fotoğraflar", text: "En az bir, en fazla on fotoğraf. Önden, yandan, içeriden ve parça etiketlerinden net çekimler." },
];

const statuses = [
  { status: "inceleniyor" as const, text: "Teklifin bize ulaştı, bilgilerin inceleniyor." },
  { status: "bilgi-bekleniyor" as const, text: "Senden ek bilgi ya da fotoğraf istedik; teklif sayfandan yanıt verebilirsin." },
  { status: "teklif-verildi" as const, text: "Sistemin için fiyat teklifimizi gönderdik; teklif sayfandan kabul edebilir ya da reddedebilirsin." },
  { status: "kabul-edildi" as const, text: "Fiyatta anlaştık; cihazı görmek ve teslim için seninle iletişime geçeriz." },
  { status: "reddedildi" as const, text: "Bu teklifle şu an ilerleyemiyoruz; varsa nedeni teklif sayfanda yazar." },
];

export default function SellPage() {
  return (
    <Container>
      <PageHeader eyebrow="Sistemini sat" title="Bilgisayarını Kurozen Gear'a sun">
        Sistemin hakkındaki bilgileri ve fotoğrafları gönder, inceleyelim. Teklifinin durumunu hesabından takip edersin.
        Şimdilik yalnızca {site.serviceArea} içindeki sistemlerle ilgileniyoruz.
      </PageHeader>

      <div className="grid gap-12 py-12 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
        <section aria-labelledby="hazirla">
          <h2 id="hazirla" className="font-display text-2xl font-bold">
            Göndermeden önce hazırla
          </h2>
          <ul className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
            {checklist.map((item) => (
              <li key={item.title} className="bg-canvas p-6">
                <item.icon className="size-5" strokeWidth={1.75} aria-hidden />
                <h3 className="mt-4 font-display text-base font-bold">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <aside aria-labelledby="basla" className="lg:pt-12">
          <div className="rounded-2xl bg-surface p-6 sm:p-8">
            <h2 id="basla" className="font-display text-xl font-bold">
              Başlamaya hazır mısın?
            </h2>
            <ul className="mt-5 flex flex-col gap-3 text-sm text-muted">
              {[
                "Teklif göndermek bir satış sözleşmesi değildir.",
                "Göndermeden önce tüm bilgilerinin özetini görürsün.",
                "Yarım kalan formun bu tarayıcıda taslak olarak saklanır.",
              ].map((line) => (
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

      <section aria-labelledby="durumlar" className="py-8">
        <SectionHeader eyebrow="Teklif durumları" title="Teklifin hangi aşamada?" id="durumlar" />
        <dl className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {statuses.map((item) => (
            <div key={item.status} className="rounded-xl border border-line p-5">
              <dt>
                <OfferStatusBadge status={item.status} />
              </dt>
              <dd className="mt-3 text-sm leading-relaxed text-muted">{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Container>
  );
}
