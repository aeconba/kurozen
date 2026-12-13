"use client";

/**
 * A browser that opened the verification link keeps the confirmed address and a proof for it (the server stores
 * only the proof's hash). With it, the next form can add the same address without another verification mail.
 */
const KEY = "kurozen:email";

export type EmailProof = { email: string; proof: string };
export type EmailChoice = { wanted: boolean; email: string };
/** "account": the record went to the signed-in customer's own, already verified address. */
export type EmailStatus = "none" | "off" | "confirmed" | "pending" | "account";

export const readEmailProof = (): EmailProof | null => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const { email, proof } = parsed as Record<string, unknown>;
    return typeof email === "string" && typeof proof === "string" && proof.length > 0 && proof.length <= 128 ? { email, proof } : null;
  } catch {
    return null;
  }
};

export const saveEmailProof = (email: string, proof: string) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ email, proof }));
  } catch {
    // Without storage the next form simply sends another verification mail.
  }
};

export const clearEmailProof = () => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
};

/** What a form adds to its request: nothing unless the box is ticked; the proof only for the address it is for. */
export const emailPayload = (value: EmailChoice): { email?: string; emailProof?: string } => {
  const email = value.email.trim().toLowerCase();
  if (!value.wanted || email === "") return {};
  const saved = readEmailProof();
  return saved && saved.email === email ? { email, emailProof: saved.proof } : { email };
};

/** The line on a success screen about the address; null when there is nothing to say. */
export const emailStatusText = (status: EmailStatus, email: string): string | null => {
  if (status === "pending") return "E-postana doğrulama bağlantısı gönderdik. Onaylayınca bildirimler oraya da gelecek.";
  if (status === "confirmed") return `Bildirimler ${email} adresine de gelecek.`;
  if (status === "account") return "Gelişmeleri hesabındaki e-posta adresine de bildireceğiz.";
  return null;
};

/** The form's own check of the address (the server checks again); undefined when the box is not ticked. */
export const emailChoiceError = (value: EmailChoice): string | undefined => {
  if (!value.wanted) return undefined;
  const email = value.email.trim();
  if (email === "") return "E-posta adresini yaz ya da kutunun işaretini kaldır.";
  if (email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Geçerli bir e-posta adresi yaz, örneğin ad@ornek.com.";
  return undefined;
};
