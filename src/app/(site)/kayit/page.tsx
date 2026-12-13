import type { Metadata } from "next";
import { RegisterForm } from "@/components/account/account-auth";
import { AuthPage } from "@/components/account/auth-page";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kayıt ol",
  description: "Adın, e-posta adresin ve telefon numaranla Kurozen Gear hesabı aç; sistemini sat, ilanlarla ilgilen, tekliflerini takip et.",
  path: "/kayit/",
  noindex: true,
});

export default function RegisterPage() {
  return (
    <AuthPage eyebrow="Hesap" title="Kurozen Gear hesabı oluştur" mode="register">
      <RegisterForm />
    </AuthPage>
  );
}
