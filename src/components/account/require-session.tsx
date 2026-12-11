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
  text = "Telefon numaranla birkaç saniyede giriş yapabilirsin.",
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
        action={<ButtonLink href={`/giris/?sonra=${encodeURIComponent(here)}`}>Telefonla giriş yap</ButtonLink>}
      >
        {text}
      </EmptyState>
    );
  }
  return <>{children(session)}</>;
};
