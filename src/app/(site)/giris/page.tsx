import type { Metadata } from "next";
import { LoginForm } from "@/components/account/account-auth";
import { AuthPage } from "@/components/account/auth-page";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Giriş yap",
  description: "Kurozen Gear hesabına e-posta adresine gelen kodla giriş yap; tekliflerini, taleplerini ve ilgilendiğin ilanları takip et.",
  path: "/giris/",
  noindex: true,
});

export default function LoginPage() {
  return (
    <AuthPage eyebrow="Hesap" title="E-Postanla Giriş Yap" mode="login">
      <LoginForm />
    </AuthPage>
  );
}
