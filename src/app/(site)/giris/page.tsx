import type { Metadata } from "next";
import { Suspense } from "react";
import { PhoneLogin } from "@/components/account/phone-login";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Giriş yap",
  description: "Kurozen Gear hesabına telefon numaranla giriş yap; sistemini satmak için teklif gönder ve tekliflerini takip et.",
  path: "/giris/",
  noindex: true,
});

export default function LoginPage() {
  return (
    <Container className="grid gap-12 py-14 lg:grid-cols-[1fr_1.1fr] lg:py-20">
      <div>
        <p className="eyebrow">Hesap</p>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Telefonunla giriş yap</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
          Şifre yok. Numarana gelen tek kullanımlık kodla giriş yaparsın; teklif göndermek ve tekliflerinin durumunu görmek
          için hesabını kullanırsın.
        </p>
        <ul className="mt-8 flex max-w-md flex-col gap-3 border-t border-line pt-6 text-sm text-muted">
          <li>Numaran hesabının kimliğidir; aynı numarayla her girişte tekliflerini görürsün.</li>
          <li>Demo sürümde SMS gönderilmez, kod ekranda gösterilir.</li>
        </ul>
      </div>
      <div className="rounded-2xl border border-line p-6 sm:p-8">
        <Suspense fallback={<LoadingBlock rows={2} />}>
          <PhoneLogin />
        </Suspense>
      </div>
    </Container>
  );
}
