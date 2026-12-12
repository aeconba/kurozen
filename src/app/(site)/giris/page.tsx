import type { Metadata } from "next";
import { Suspense } from "react";
import { PhoneLogin } from "@/components/account/phone-login";
import { Mark } from "@/components/brand";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";
import { serverMode } from "@/lib/api";

export const metadata: Metadata = pageMeta({
  title: "Giriş yap",
  description: "Kurozen Gear hesabına telefon numaranla giriş yap; sistemini satmak için teklif gönder ve tekliflerini takip et.",
  path: "/giris/",
  noindex: true,
});

const points = serverMode
  ? [
      "Numaran tekliflerine eklenir; seninle bu numaradan iletişime geçeriz.",
      "Teklif gönderince sana özel bir takip bağlantısı verilir; tekliflerini bu tarayıcıda ve o bağlantıyla görürsün.",
      "Şifre ya da doğrulama kodu yok.",
    ]
  : [
      "Numaran hesabının kimliğidir; aynı numarayla her girişte tekliflerini görürsün.",
      "Teklif göndermek ve durumunu takip etmek için giriş yeterli.",
      "Demo sürümde SMS gönderilmez, kod ekranda gösterilir.",
    ];

export default function LoginPage() {
  return (
    <Container className="py-8 sm:py-14 lg:py-20">
      <div className="grid overflow-hidden rounded-2xl border border-line lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="dark flex flex-col justify-between gap-10 bg-canvas p-6 text-fg sm:p-10 lg:p-12">
          <div>
            <p className="eyebrow">Hesap</p>
            <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              Telefonunla giriş yap
            </h1>
            <ul className="mt-6 hidden max-w-sm flex-col gap-3 text-sm leading-relaxed text-muted sm:flex">
              {points.map((point) => (
                <li key={point} className="flex gap-3">
                  <span aria-hidden className="mt-2 h-px w-3 shrink-0 bg-line-strong" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-center gap-5 lg:w-fit lg:flex-col lg:gap-5">
            <Mark tone="white" className="w-16 sm:w-20 lg:w-28" />
            <p className="font-display text-lg font-normal sm:text-xl">{site.slogan}</p>
          </div>
        </aside>
        <div className="p-6 sm:p-10 lg:p-12">
          <Suspense fallback={<LoadingBlock rows={2} />}>
            <PhoneLogin />
          </Suspense>
        </div>
      </div>
    </Container>
  );
}
