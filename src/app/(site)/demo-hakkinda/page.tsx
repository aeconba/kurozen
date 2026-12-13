import type { Metadata } from "next";
import Link from "next/link";
import { ClearSiteData } from "@/components/legal/clear-site-data";
import { Container, PageHeader } from "@/components/section";
import { Notice } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { DEMO_ACCOUNT } from "@/lib/demo-accounts";
import { APP_VERSION } from "@/lib/version";

export const metadata: Metadata = pageMeta({
  title: "Demo hakkında",
  description: "Kurozen Gear sitesinin bu sürümü bir demodur: neyin gerçek, neyin örnek olduğu ve nasıl denenebileceği.",
  path: "/demo-hakkinda/",
});

const limits = [
  {
    title: "Veriler yalnızca bu tarayıcıda",
    text: "Teklifler, ilanlar, ilgi bildirimleri ve fotoğraflar sunucuya gönderilmez; bu tarayıcının yerel depolamasında tutulur. Başka bir cihazdan ya da tarayıcıdan bakan biri bunları göremez.",
  },
  {
    title: "E-posta gönderilmez",
    text: "Kayıtta ve girişte doğrulama kodu ekranda gösterilir. Gerçek bir e-posta gönderilmez ve adresin sana ait olduğu doğrulanmaz.",
  },
  {
    title: "Oturum yalnızca tarayıcıda",
    text: "Giriş bilgisi bu tarayıcının depolamasında tutulur ve sunucu tarafında bir güvenlik sağlamaz. Çıkış yaptığında oturum, bekleyen kod ve gönderilmemiş teklif taslağı bu tarayıcıdan silinir.",
  },
  {
    title: "Yönetim paneli güvenli değil",
    text: "Yönetim paneline herkes girebilir; erişim kontrolü yalnızca tarayıcıda yapılır. Canlı kullanımda yetkilendirme sunucu tarafında kurulmalıdır.",
  },
  {
    title: "İlanlar ve teklifler örnek",
    text: "“Örnek” etiketli ilanlar ve teklifler gerçek değildir; görseller de temsilidir. Fiyatlar yalnızca arayüzü göstermek içindir.",
  },
  {
    title: `Sürüm v${APP_VERSION}`,
    text: "Alt bilgideki sürüm numarası yalnızca hangi demo derlemesinin yayında olduğunu gösterir. Bir üretim sürümü ya da güvenlik garantisi anlamına gelmez.",
  },
  {
    title: "Yasal metinler taslak",
    text: "Yasal sayfalar hukukçu tarafından gözden geçirilmemiş taslaklardır ve işletme bilgileri yer tutucu olarak bırakılmıştır.",
  },
];

export default function DemoAboutPage() {
  return (
    <Container className="pb-16">
      <PageHeader eyebrow="Demo" title="Bu site bir demo">
        Kurozen Gear&rsquo;ın sitesinin nasıl çalışacağını göstermek için hazırlandı. Tüm akışlar denenebilir, ama hiçbir
        şey gerçek bir sunucuya gitmez.
      </PageHeader>

      <div className="grid gap-12 py-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
        <section aria-labelledby="sinirlar">
          <h2 id="sinirlar" className="font-display text-2xl font-bold">
            Bilmen gerekenler
          </h2>
          <ul className="mt-6 flex flex-col divide-y divide-line border-y border-line">
            {limits.map((item) => (
              <li key={item.title} className="py-5">
                <h3 className="font-display font-bold">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="dene" className="flex flex-col gap-6">
          <div className="rounded-2xl bg-surface p-6 sm:p-8">
            <h2 id="dene" className="font-display text-xl font-bold">
              Nasıl denerim?
            </h2>
            <ol className="mt-5 flex list-decimal flex-col gap-3 pl-5 text-sm leading-relaxed text-muted">
              <li>
                <Link href="/giris/" className="font-semibold text-fg underline underline-offset-4">
                  Giriş sayfasında
                </Link>{" "}
                demo hesabını ({DEMO_ACCOUNT.email}) kullan; hazır örnek teklifleri görürsün. İstersen{" "}
                <Link href="/kayit/" className="font-semibold text-fg underline underline-offset-4">
                  kendi deneme hesabını aç
                </Link>
                .
              </li>
              <li>
                <Link href="/teklif-olustur/" className="font-semibold text-fg underline underline-offset-4">
                  Teklif oluştur
                </Link>
                , fotoğraf ekle ve gönder.
              </li>
              <li>
                <Link href="/yonetim/" className="font-semibold text-fg underline underline-offset-4">
                  Yönetim panelinde
                </Link>{" "}
                teklifi kabul et, reddet ya da ek bilgi iste; ilan oluştur ve yayınla.
              </li>
              <li>Hesabına dönüp teklifinin durumunu ve mesajları gör.</li>
            </ol>
          </div>
          <div className="rounded-2xl border border-line p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold">Baştan başla</h2>
            <p className="mt-2 text-sm text-muted">
              Demo verilerini sıfırlamak için bu tarayıcıdaki tüm site verilerini silebilirsin. Örnek veriler bir sonraki
              ziyarette yeniden yüklenir.
            </p>
            <ClearSiteData />
          </div>
          <Notice tone="warn">Demo sürümüne gerçek kişisel bilgilerini girme.</Notice>
        </section>
      </div>
    </Container>
  );
}
