import { CalendarClock, ClipboardCheck, MessageCircle, RotateCcw, ShieldCheck, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/section";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Kurozen garantisi",
  description: "“1 ay Kurozen garantisi” yazan ilanlarda garanti neyi kapsar, nasıl başvurulur, ayıplı üründe ne yapılır.",
  path: "/garanti/",
});

const facts = [
  { icon: CalendarClock, title: "1 ay (30 gün)", text: "Süre, ürünü teslim aldığın gün başlar." },
  { icon: ClipboardCheck, title: "Raporla birlikte", text: "Ürünün kontrol raporunda yazanlar, teslimdeki durumunu gösterir." },
  { icon: Wrench, title: "Onarım, değişim ya da geri alım", text: "Ayıplı veya kusurlu çıkan üründe bu üçünden biri yapılır." },
];

const steps = [
  { title: "Bize yaz", text: "İlanın bağlantısıyla birlikte sorunu ve mümkünse bir fotoğraf ya da video gönder." },
  { title: "Birlikte bakalım", text: `Ürünü ${site.serviceArea} içinde birlikte kontrol ederiz; gerekirse testleri tekrarlarız.` },
  { title: "Çözüm", text: "Sorun kapsamdaysa ürünü onarırız, eşdeğeriyle değiştiririz ya da ücretini iade ederek geri alırız." },
];

const outOfScope = [
  "Kullanım hatasından, düşme veya kırılmadan doğan hasarlar",
  "Sıvı teması ve aşırı nem",
  "Kurozen dışında açılan, onarılan ya da değiştirilen parçalar (yetkisiz müdahale)",
  "İlanda veya kontrol raporunda önceden belirtilmiş kusurlar",
  "Yazılım, işletim sistemi ve sonradan kurulan programlardan kaynaklanan sorunlar",
  "Pil gibi sarf parçalarda normal kullanıma bağlı yıpranma",
];

export default function WarrantyPage() {
  return (
    <Container>
      <PageHeader eyebrow="Garanti" title="Kurozen garantisi">
        Sattığımız ürünlerin arkasında duruyoruz. &ldquo;1 ay Kurozen garantisi&rdquo; yazan ilanlarda, teslimden sonraki 1
        ay içinde ortaya çıkan ayıp ve kusurları biz çözüyoruz.
      </PageHeader>

      <div className="grid gap-12 py-12 lg:grid-cols-[1fr_320px] lg:gap-16">
        <div className="min-w-0">
          <ul className="grid gap-3 sm:grid-cols-3">
            {facts.map((fact) => (
              <li key={fact.title} className="rounded-xl border border-line p-5">
                <fact.icon className="size-5" strokeWidth={1.75} aria-hidden />
                <p className="mt-3 font-display font-bold">{fact.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{fact.text}</p>
              </li>
            ))}
          </ul>

          <div className="legal-prose mt-12">
            <h2>Neyi Kapsar?</h2>
            <p>
              İlanında &ldquo;1 ay Kurozen garantisi&rdquo; yazan ürünlerde, teslim gününden başlayarak 30 gün içinde normal
              kullanımda ortaya çıkan ve ilanda ya da kontrol raporunda belirtilmemiş arızalar garanti kapsamındadır. Garanti
              teslim gününden başlar; satış ve teslim yalnızca {site.serviceArea} içinde yapılır.
            </p>

            <h2>Ayıplı veya Kusurlu Ürün</h2>
            <p>
              Kurozen garantisi kapsamındaki ürün ayıplı ya da kusurlu çıkarsa onarım, eşdeğer ürünle değişim ya da ücret
              iadesiyle geri alım sunarız; ürünü birlikte inceleyip seçenekleri seninle konuşuruz. Tüketici mevzuatının sana
              tanıdığı seçimlik haklar (ücretsiz onarım, değişim, bedel indirimi, sözleşmeden dönme) bundan bağımsız olarak
              saklıdır.
            </p>

            <h2>Fikir Değişikliği</h2>
            <p>
              Yüz yüze teslim edilen ve sorunsuz çalışan üründe fikir değişikliği nedeniyle iade yapılmaz. Bu yüzden teslimde
              ürünü birlikte kontrol etmeni, kontrol raporunu okumanı öneririz. Satış uzaktan kurulduysa mevzuattaki cayma
              hakkın saklıdır.
            </p>

            <h2>Kapsam Dışı</h2>
            <ul>
              {outOfScope.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>

            <h2>Garantisiz İlanlar</h2>
            <p>
              &ldquo;Garantisiz, olduğu gibi satılır&rdquo; yazan ilanlarda Kurozen garantisi yoktur. Bu ürünlerde de ilanda ya
              da raporda belirtilmeyen bir ayıp çıkarsa yasal hakların saklıdır.
            </p>

            <h2>Üretici Garantisi</h2>
            <p>
              Bazı ürünlerin üretici garantisi devam ediyor olabilir; bu durum ilanda ve filtrelerde &ldquo;Üretici
              garantili&rdquo; olarak ayrıca belirtilir. Kurozen garantisi üretici garantisinin yerine geçmez, ona ek olarak verilir.
            </p>
          </div>

          <h2 className="mt-12 font-display text-xl font-bold tracking-tight">Nasıl Başvurulur?</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-line p-4">
                <span className="flex size-7 items-center justify-center rounded-full bg-inverse font-display text-xs font-bold text-inverse-fg">
                  {index + 1}
                </span>
                <p className="mt-3 font-semibold">{step.title}</p>
                <p className="mt-1 text-sm text-muted">{step.text}</p>
              </li>
            ))}
          </ol>

          <Notice tone="info" title="Yasal hakların saklıdır" className="mt-10 max-w-[72ch]">
            Bu garanti, 6502 sayılı Tüketicinin Korunması Hakkında Kanun&rsquo;dan doğan haklarını kısıtlamaz. Bu sayfa
            hukuki danışmanlık değildir ve mevzuata uygunluk garantisi vermez; ayrıntılar için{" "}
            <Link href="/yasal/iade-teslimat/" className="font-semibold underline underline-offset-4">
              iptal, iade, teslimat ve garanti
            </Link>{" "}
            sayfasına bakabilirsin.
          </Notice>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-6">
            <ShieldCheck className="size-6" strokeWidth={1.75} aria-hidden />
            <p className="mt-3 font-display text-lg font-bold">Bir sorun mu var?</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              İlanın bağlantısını ve sorunu yaz, en kısa sürede dönelim.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <ButtonLink href="/iletisim/">
                <MessageCircle className="size-4" aria-hidden />
                Bize ulaş
              </ButtonLink>
              <ButtonLink href="/ilanlar/?ozellik=raporlu" variant="secondary">
                <RotateCcw className="size-4" aria-hidden />
                Kontrol raporlu ilanlar
              </ButtonLink>
            </div>
          </div>
        </aside>
      </div>
    </Container>
  );
}
