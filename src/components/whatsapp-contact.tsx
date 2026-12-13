"use client";

import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/contact-links";
import { useSiteContact } from "@/lib/server-config";
import { ButtonAnchor } from "./ui/button";

/** Contact page card for WhatsApp; shown only when a number is set in the panel. */
export const WhatsAppContact = () => {
  const href = whatsappLink(useSiteContact().whatsapp, "Merhaba, Kurozen Gear hakkında bilgi almak istiyorum.");
  if (!href) return null;
  return (
    <li className="rounded-xl border border-line p-5">
      <p className="font-display font-bold">WhatsApp</p>
      <p className="mt-1 text-sm text-muted">Sorularını mesajla iletebilirsin.</p>
      <ButtonAnchor href={href} size="sm" className="mt-4">
        <MessageCircle className="size-4" aria-hidden /> WhatsApp&rsquo;tan yaz
      </ButtonAnchor>
    </li>
  );
};
