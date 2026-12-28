"use client";

import { usePathname } from "next/navigation";
import { ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";

export const signInText = "E-posta adresine gelen kodla birkaç saniyede giriş yapabilirsin. Hesabın yoksa kayıt olman bir dakika sürer.";

/** This page with its query and hash, to come back to after sign-in. Read only on the client (after hydration). */
export const useReturnPath = () => {
  const pathname = usePathname();
  return typeof window === "undefined" ? pathname : `${pathname}${window.location.search}${window.location.hash}`;
};

/** "Giriş yap" and "Kayıt ol", both coming back to `back` once done. */
export const SignInActions = ({ back, align = "center" }: { back: string; align?: "center" | "start" }) => (
  <div className={cn("flex flex-wrap gap-3", align === "center" ? "justify-center" : "justify-start")}>
    <ButtonLink href={`/giris/?sonra=${encodeURIComponent(back)}`}>Giriş yap</ButtonLink>
    <ButtonLink href={`/kayit/?sonra=${encodeURIComponent(back)}`} variant="secondary">
      Kayıt ol
    </ButtonLink>
  </div>
);

/** The sign-in request inside a dialog or a card that already has its own heading: one sentence and the two buttons. */
export const SignInNote = ({ title, text = signInText }: { title: string; text?: string }) => {
  const back = useReturnPath();
  return (
    <div className="flex flex-col items-start gap-4" role="status">
      <p className="text-sm leading-relaxed text-muted">
        <span className="font-semibold text-fg">{title}.</span> {text}
      </p>
      <SignInActions back={back} align="start" />
    </div>
  );
};

/** A small dialog asking a signed-out visitor to sign in, for buttons that act at once (favourites). */
export const SignInDialog = ({ open, onClose, title, text }: { open: boolean; onClose: () => void; title: string; text?: string }) => (
  <Dialog open={open} onClose={onClose} title={title} size="sm">
    {open && <SignInNote title="Üye girişi gerekiyor" text={text} />}
  </Dialog>
);
