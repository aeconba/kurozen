"use client";

import { ArrowRight } from "lucide-react";
import { useSession } from "@/lib/client-store";
import { maskPhone } from "@/lib/validation";
import { ButtonLink } from "../ui/button";

/** Primary action on the sell page: straight to the form when signed in, otherwise login first. */
export const SellCta = () => {
  const { ready, session } = useSession();
  if (!ready) return <span aria-hidden className="inline-block h-13 w-56" />;
  if (session) {
    return (
      <div className="flex flex-col items-start gap-2">
        <ButtonLink href="/teklif-olustur/" size="lg">
          Teklif oluştur
          <ArrowRight className="size-4" aria-hidden />
        </ButtonLink>
        <p className="text-xs text-subtle">{maskPhone(session.phone)} ile giriş yapıldı</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <ButtonLink href={`/giris/?sonra=${encodeURIComponent("/teklif-olustur/")}`} size="lg">
        Telefonla giriş yap ve başla
        <ArrowRight className="size-4" aria-hidden />
      </ButtonLink>
      <p className="text-xs text-subtle">Giriş birkaç saniye sürer, şifre gerekmez.</p>
    </div>
  );
};
