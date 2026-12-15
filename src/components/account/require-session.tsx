"use client";

import { LogIn } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { useSession, type Session } from "@/lib/client-store";
import { clearDemoSession } from "@/lib/sign-out";
import { ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock } from "../ui/states";

let checked = false;

/**
 * Live site: the sign-in shown here is kept in this browser, so once per page load the server is asked whether it
 * still holds the session. A deleted or banned account, or one signed out elsewhere, is signed out here too.
 */
const useServerSessionCheck = (signedIn: boolean) => {
  useEffect(() => {
    if (!serverMode || !signedIn || checked) return;
    checked = true;
    apiGet<{ customer: unknown }>("customer/me")
      .then((answer) => {
        if (answer.customer === null) clearDemoSession();
      })
      .catch(() => undefined);
  }, [signedIn]);
};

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
  useServerSessionCheck(Boolean(session));
  if (!ready) return <LoadingBlock rows={2} />;
  if (!session) {
    const here = typeof window === "undefined" ? pathname : `${pathname}${window.location.search}${window.location.hash}`;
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
