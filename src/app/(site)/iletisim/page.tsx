import { ArrowUpRight, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InstagramIcon } from "@/components/icons";
import { Container, PageHeader } from "@/components/section";
import { ButtonAnchor } from "@/components/ui/button";
import { BusinessField, Notice } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site, whatsappChat } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "İletişim",
  description: `Kurozen Gear'a Instagram'dan @${site.instagram.handle} hesabı üzerinden ulaşabilirsin. ${site.serviceArea} içi alım ve satış.`,
  path: "/iletisim/",
});

const businessRows: Array<{ field: keyof typeof site.business; label: string }> = [
  { field: "legalName", label: "Ticari unvan / ad soyad" },
  { field: "address", label: "Adres" },
  { field: "phone", label: "Telefon" },
  { field: "email", label: "E-posta" },
  { field: "workingHours", label: "Çalışma saatleri" },
  { field: "taxOffice", label: "Vergi dairesi" },
  { field: "taxNumber", label: "Vergi numarası" },
  { field: "mersis", label: "MERSİS numarası" },
  { field: "kep", label: "KEP adresi" },
];

export default function ContactPage() {
  return (
    <Container>
      <PageHeader eyebrow="İletişim" title="Bize ulaş">
        Şu an en hızlı yol Instagram. Bir ilanla ilgili soruların için ilan sayfasındaki &ldquo;İlgileniyorum&rdquo;
        butonunu, sistemini satmak için teklif formunu kullanabilirsin.
      </PageHeader>

      <div className="grid gap-10 py-12 lg:grid-cols-2 lg:gap-16">
        <section aria-labelledby="kanallar">
          <h2 id="kanallar" className="font-display text-2xl font-bold">
            İletişim kanalları
          </h2>
          <ul className="mt-6 flex flex-col gap-4">
            <li className="rounded-xl border border-line p-5">
              <div className="flex items-start gap-4">
                <InstagramIcon className="mt-0.5 size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">Instagram</p>
                  <p className="mt-1 text-sm text-muted">@{site.instagram.handle}: ilanlar, duyurular ve mesajlar.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <ButtonAnchor href={site.instagram.dm} size="sm">
                      <MessageCircle className="size-4" aria-hidden /> Mesaj gönder
                    </ButtonAnchor>
                    <ButtonAnchor href={site.instagram.url} size="sm" variant="secondary">
                      Profili aç <ArrowUpRight className="size-4" aria-hidden />
                    </ButtonAnchor>
                  </div>
                </div>
              </div>
            </li>
            {site.whatsapp && (
              <li className="rounded-xl border border-line p-5">
                <p className="font-display font-bold">WhatsApp</p>
                <p className="mt-1 text-sm text-muted">Sorularını mesajla iletebilirsin.</p>
                <ButtonAnchor href={whatsappChat("Merhaba, Kurozen Gear hakkında bilgi almak istiyorum.") ?? "#"} size="sm" className="mt-4">
                  <MessageCircle className="size-4" aria-hidden /> WhatsApp&rsquo;tan yaz
                </ButtonAnchor>
              </li>
            )}
            <li className="rounded-xl border border-line p-5 text-sm">
              <p className="font-display font-bold">Telefon ve e-posta</p>
              <p className="mt-1 text-muted">
                Telefon: <BusinessField field="phone" label="Telefon" />
                <br />
                E-posta: <BusinessField field="email" label="E-posta" />
              </p>
            </li>
          </ul>
          <Notice className="mt-6">
            Hizmet bölgemiz şimdilik yalnızca {site.serviceArea}. Fiziksel mağazamız yok; buluşma ve teslim ayrıntıları
            karşılıklı olarak belirlenir.
          </Notice>
        </section>

        <section id="isletme-bilgileri" aria-labelledby="isletme-bilgileri-baslik" className="scroll-mt-24">
          <h2 id="isletme-bilgileri-baslik" className="font-display text-2xl font-bold">
            İşletme bilgileri
          </h2>
          <p className="mt-2 text-sm text-muted">
            Köşeli parantez içindeki alanlar henüz belirlenmemiştir ve işletme bilgileri netleşince doldurulacaktır.
          </p>
          <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
            {businessRows.map((row) => (
              <div key={row.field} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
                <dt className="text-subtle">{row.label}</dt>
                <dd className="text-fg">
                  <BusinessField field={row.field} label={row.label} />
                </dd>
              </div>
            ))}
            <div className="grid gap-1 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
              <dt className="text-subtle">Alan adı</dt>
              <dd>{site.domain}</dd>
            </div>
          </dl>
          <p className="mt-6 text-sm text-muted">
            Kişisel verilerinle ilgili başvurular için{" "}
            <Link href="/yasal/kvkk-aydinlatma/" className="text-fg underline underline-offset-4">
              KVKK aydınlatma metnine
            </Link>{" "}
            bakabilirsin.
          </p>
        </section>
      </div>
    </Container>
  );
}
