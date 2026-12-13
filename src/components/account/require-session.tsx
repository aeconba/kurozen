"use client";

import { LogIn } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSession, type Session } from "@/lib/client-store";
import { ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock } from "../ui/states";

/** Renders children only for a signed-in visitor; otherwise offers the login page and returns here after. */
export const RequireSession = ({
  children,
  title = "Devam etmek için giriş yap",
  text = "E-posta adresine gelen kodla birkaç saniyede giriş yapabilirsin. Hesabın yoksa kayıt olman bir dakika sürer.",
}: {
  children: (session: Session) => ReactNode;
  title?: string;
  text?: string;
}) => {
  const { ready, session } = useSession();
  const pathname = usePathname();
  if (!ready) return <LoadingBlock rows={2} />;
  if (!session) {
    const here = typeof window === "undefined" ? pathname : `${pathname}${window.location.search}`;
    return (
      <EmptyState
        icon={LogIn}
        title={title}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href={`/giris/?sonra=${encodeURIComponent(here)}`}>Giriş yap</ButtonLink>
            <ButtonLink href={`/kayit/?sonra=${encodeURIComponent(here)}`} variant="secondary">
              Kayıt ol
            </ButtonLink>
          </div>
        }
      >
        {text}
      </EmptyState>
    );
  }
  return <>{children(session)}</>;
};
