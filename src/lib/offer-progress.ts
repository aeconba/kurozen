import type { Offer, OfferStatus } from "./types";

export type ProgressStepKey = "gonderildi" | "inceleme" | "teklif" | "sonuc";
export type ProgressState = "done" | "current" | "upcoming" | "skipped";
export type ProgressTone = "neutral" | "warn" | "ok" | "danger";

export type ProgressStep = {
  key: ProgressStepKey;
  label: string;
  state: ProgressState;
  tone: ProgressTone;
  /** Short line under the current step ("Sıra sende"). */
  note?: string;
};

const isFinal = (status: OfferStatus) => status === "kabul-edildi" || status === "reddedildi";

/** Events that set a status, in order (internal notes never do). */
const statusChanges = (offer: Offer) => offer.events.filter((event) => event.kind !== "dahili-not" && event.status !== undefined);

/** The status the offer had just before its latest status change. */
const previousStatus = (offer: Offer): OfferStatus | undefined => statusChanges(offer).at(-2)?.status;

/** Whether the seller's own decision on our price set the current status (a later internal note does not count). */
export const closedBySeller = (offer: Offer) => statusChanges(offer).at(-1)?.kind === "satici-karari";

/**
 * A closed offer went through the price step when it was decided on a price offer, or accepted with our price in one
 * go; an offer turned down during review skips it.
 */
const pricedBeforeClosing = (offer: Offer) =>
  previousStatus(offer) === "teklif-verildi" || (offer.status === "kabul-edildi" && offer.quotedPrice != null);

/**
 * The four steps the seller sees: sent, review, our price, result. Follows the current status, so an offer sent back
 * for more information after a price offer shows the review step as current again.
 */
export const offerProgress = (offer: Offer): ProgressStep[] => {
  const { status } = offer;
  const final = isFinal(status);
  const bySeller = closedBySeller(offer);

  const review: ProgressStep =
    status === "inceleniyor"
      ? { key: "inceleme", label: "İnceleme", state: "current", tone: "neutral", note: "Şu an" }
      : status === "bilgi-bekleniyor"
        ? { key: "inceleme", label: "İnceleme", state: "current", tone: "warn", note: "Bilgi bekleniyor" }
        : { key: "inceleme", label: "İnceleme", state: "done", tone: "neutral" };

  const price: ProgressStep =
    status === "teklif-verildi"
      ? { key: "teklif", label: "Fiyat teklifi", state: "current", tone: "neutral", note: "Sıra sende" }
      : final
        ? { key: "teklif", label: "Fiyat teklifi", state: pricedBeforeClosing(offer) ? "done" : "skipped", tone: "neutral" }
        : { key: "teklif", label: "Fiyat teklifi", state: "upcoming", tone: "neutral" };

  const result: ProgressStep =
    status === "kabul-edildi"
      ? { key: "sonuc", label: bySeller ? "Anlaşıldı" : "Kabul edildi", state: "done", tone: "ok" }
      : status === "reddedildi"
        ? { key: "sonuc", label: bySeller ? "Reddettin" : "Reddedildi", state: "done", tone: bySeller ? "neutral" : "danger" }
        : { key: "sonuc", label: "Sonuç", state: "upcoming", tone: "neutral" };

  return [{ key: "gonderildi", label: "Gönderildi", state: "done", tone: "neutral" }, review, price, result];
};

/** 1-based position of the step the offer is on (the last step once it is closed). */
export const currentStepNumber = (steps: ProgressStep[]) => {
  const index = steps.findIndex((step) => step.state === "current");
  return index === -1 ? steps.length : index + 1;
};
