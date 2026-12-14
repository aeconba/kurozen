/**
 * Kurozen's own price data. Hardware is matched by a "model key" (rtx 3060 ti, rx 6700 xt, i5-12400f, ryzen 5 5600x):
 * the part of a name that decides the price. The server applies the same rules in pricing.php; both are checked
 * against scripts/fixtures/model-keys.json.
 */

const patterns: Array<[RegExp, (match: RegExpExecArray) => string]> = [
  [/\b(rtx|gtx)\s*(\d{3,4})\s*(ti\s*super|ti|super)?(?![a-z0-9])/, (m) => [m[1], m[2], m[3]?.replace(/\s+/, " ")].filter(Boolean).join(" ")],
  [/\brx\s*(\d{3,4})(m)?\s*(xtx|xt|gre)?(?![a-z0-9])/, (m) => ["rx", m[2] ? `${m[1]} laptop` : m[1], m[3]].filter(Boolean).join(" ")],
  [/\barc\s*([ab]\d{3})(?![a-z0-9])/, (m) => `arc ${m[1]}`],
  [/\bi([3579])\s*-?\s*(\d{4,5})([a-z]{0,2})(?![a-z0-9])/, (m) => `i${m[1]}-${m[2]}${m[3]}`],
  [/\bryzen\s*([3579])\s*(\d{4})(x3d|xt|x|ge|g)?(?![a-z0-9])/, (m) => `ryzen ${m[1]} ${m[2]}${m[3] ?? ""}`],
];

const GPU_PATTERNS = 3;
const MOBILE = /(?<![a-z0-9])(laptop|mobile|max ?-?q|dizüstü|notebook)(?![a-z0-9])/;

/** Lower case, Turkish dotted İ as i, every kind of space as a plain one. */
const normalize = (text: string) =>
  text.replace(/İ/g, "i").toLowerCase().replace(/\u0307/g, "").replace(/[\s\u00a0\u2000-\u200b\u202f\u205f\u3000]+/g, " ");

/**
 * Every model key in a text, GPUs first. A laptop graphics chip shares a desktop card's name but not its price, so
 * its key ends in "laptop" and the two are never pooled.
 */
export const modelKeys = (text: string) => {
  const lower = normalize(text);
  const mobile = MOBILE.test(lower);
  const keys: string[] = [];
  patterns.forEach(([pattern, key], index) => {
    const match = pattern.exec(lower);
    if (!match) return;
    const found = key(match);
    keys.push(index < GPU_PATTERNS && mobile && !found.endsWith(" laptop") ? `${found} laptop` : found);
  });
  return keys;
};

export const modelKey = (text: string): string | null => modelKeys(text)[0] ?? null;

const ROUND = 250;

const percentile = (sorted: number[], p: number) => {
  const index = p * (sorted.length - 1);
  const below = sorted[Math.floor(index)] ?? 0;
  const above = sorted[Math.ceil(index)] ?? below;
  return below + (above - below) * (index - Math.floor(index));
};

/**
 * The middle half of the prices, rounded to 250 ₺. Fewer than three prices give nothing, so one deal is never
 * shown as "the price".
 */
export const priceRange = (values: number[]) => {
  if (values.length < 3) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    low: Math.round(percentile(sorted, 0.25) / ROUND) * ROUND,
    high: Math.round(percentile(sorted, 0.75) / ROUND) * ROUND,
    count: values.length,
  };
};
