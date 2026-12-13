/**
 * DEMO doğrulama kodu. Gerçek e-posta gönderilmez; kod ekranda gösterilir.
 * Canlıda kod sunucuda üretilir, e-postayla gönderilir ve
 * tarayıcıya asla geri dönmez (server/api/lib/customer.php).
 */

const OTP_KEY = "kurozen:otp";
export const OTP_TTL_MS = 3 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 30 * 1000;

type PendingCode = { phone: string; code: string; issuedAt: number; attempts: number };

const readPending = (): PendingCode | null => {
  try {
    const raw = sessionStorage.getItem(OTP_KEY);
    return raw ? (JSON.parse(raw) as PendingCode) : null;
  } catch {
    return null;
  }
};

const writePending = (pending: PendingCode | null) => {
  if (pending) sessionStorage.setItem(OTP_KEY, JSON.stringify(pending));
  else sessionStorage.removeItem(OTP_KEY);
};

const randomCode = () => {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String((values[0] ?? 0) % 1_000_000).padStart(6, "0");
};

/** `phone` is the address (or number) the code was asked for; the demo accounts use the e-mail address. */
export const requestDemoCode = (phone: string, now = Date.now()) => {
  const pending: PendingCode = { phone, code: randomCode(), issuedAt: now, attempts: 0 };
  writePending(pending);
  return { code: pending.code, expiresAt: now + OTP_TTL_MS };
};

export type VerifyResult = "ok" | "wrong" | "expired" | "locked" | "missing";

export const verifyDemoCode = (phone: string, code: string, now = Date.now()): VerifyResult => {
  const pending = readPending();
  if (!pending || pending.phone !== phone) return "missing";
  if (now - pending.issuedAt > OTP_TTL_MS) {
    writePending(null);
    return "expired";
  }
  if (pending.code === code.trim()) {
    writePending(null);
    return "ok";
  }
  const attempts = pending.attempts + 1;
  if (attempts >= OTP_MAX_ATTEMPTS) {
    writePending(null);
    return "locked";
  }
  writePending({ ...pending, attempts });
  return "wrong";
};

/** Forgets any code waiting to be entered (used on sign-out). */
export const clearPendingCode = () => writePending(null);
