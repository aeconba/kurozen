import { CheckCircle2, HandCoins, Hourglass, MessageCircleQuestion, XCircle, type LucideIcon } from "lucide-react";
import type { OfferStatus } from "@/lib/types";

/** One icon and one accent per status, so the states differ by shape as well as colour. */
export const offerStatusStyle: Record<OfferStatus, { icon: LucideIcon; accent: string; text: string; soft: string }> = {
  inceleniyor: { icon: Hourglass, accent: "border-l-fg", text: "text-fg", soft: "bg-raised" },
  "bilgi-bekleniyor": { icon: MessageCircleQuestion, accent: "border-l-warn", text: "text-warn", soft: "bg-warn-soft" },
  "teklif-verildi": { icon: HandCoins, accent: "border-l-fg", text: "text-fg", soft: "bg-raised" },
  "kabul-edildi": { icon: CheckCircle2, accent: "border-l-ok", text: "text-ok", soft: "bg-ok-soft" },
  reddedildi: { icon: XCircle, accent: "border-l-danger", text: "text-danger", soft: "bg-danger-soft" },
};
