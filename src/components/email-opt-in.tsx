"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { serverMode } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import type { EmailChoice } from "@/lib/email-proof";
import { useServerConfig } from "@/lib/server-config";

export const noEmail: EmailChoice = { wanted: false, email: "" };

/** True when the site sends customers e-mail: server build, mail configured and switched on in the panel. */
export const useCustomerMail = () => {
  const config = useServerConfig();
  return serverMode && config?.mail === true;
};

/**
 * E-mail news about a form's record. Signed in, it goes to the account's address (verified at sign-up) without
 * asking; signed out, the form offers sign-in or sign-up instead of a separate address box.
 */
export const EmailOptIn = (_props: { value?: EmailChoice; onChange?: (value: EmailChoice) => void; attempted?: boolean }) => {
  const on = useCustomerMail();
  const { session } = useSession();
  const pathname = usePathname();
  if (!on) return null;
  const here = typeof window === "undefined" ? pathname : `${pathname}${window.location.search}`;
  return (
    <p className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3.5 text-[13px] leading-relaxed text-muted">
      <Mail className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
      {session ? (
        <span>
          Gelişmeleri <span className="font-semibold text-fg">{session.email}</span> adresine e-postayla bildireceğiz.
        </span>
      ) : (
        <span>
          Gelişmeleri e-postayla almak istersen{" "}
          <Link href={`/giris/?sonra=${encodeURIComponent(here)}`} className="font-semibold text-fg underline underline-offset-2">
            giriş yap
          </Link>{" "}
          ya da{" "}
          <Link href={`/kayit/?sonra=${encodeURIComponent(here)}`} className="font-semibold text-fg underline underline-offset-2">
            kayıt ol
          </Link>
          .
        </span>
      )}
    </p>
  );
};
