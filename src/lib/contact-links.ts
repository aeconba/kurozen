/** Hosts a Google review link may point to; the server checks the same list (GOOGLE_REVIEW_HOSTS). */
const GOOGLE_REVIEW_HOSTS = new Set(["google.com", "www.google.com", "search.google.com", "maps.google.com", "g.page", "maps.app.goo.gl"]);

/** wa.me link to a 905xxxxxxxxx number with a prefilled message, or null when there is no valid number. */
export const whatsappLink = (number: string | null, text: string) =>
  number && /^905\d{9}$/.test(number) ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null;

/** An https link on a Google host, without user, password or port, at most 300 characters. */
export const isGoogleReviewUrl = (value: string) => {
  if (value.length > 300 || !value.startsWith("https://") || /[\s<>"\\\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && GOOGLE_REVIEW_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
};
