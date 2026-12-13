/**
 * Lists kept only in this browser (localStorage): nothing here is sent anywhere.
 */
const FAVORITE_PRICES_KEY = "kurozen:favori-fiyat";

const readObject = (key: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** The price each favorite had when it was added, so the favorites page can say how much it dropped since. */
export const readFavoritePrices = (): Record<string, number> => {
  if (typeof window === "undefined") return {};
  const prices: Record<string, number> = {};
  for (const [id, price] of Object.entries(readObject(FAVORITE_PRICES_KEY))) {
    if (typeof price === "number" && Number.isFinite(price) && price > 0) prices[id] = price;
  }
  return prices;
};

const writeFavoritePrices = (prices: Record<string, number>) => {
  try {
    if (Object.keys(prices).length === 0) localStorage.removeItem(FAVORITE_PRICES_KEY);
    else localStorage.setItem(FAVORITE_PRICES_KEY, JSON.stringify(prices));
  } catch {
    // Storage full or blocked: the drop note is a nicety.
  }
};

export const rememberFavoritePrice = (id: string, price: number) => writeFavoritePrices({ ...readFavoritePrices(), [id]: price });

export const forgetFavoritePrice = (id: string) => {
  const { [id]: _removed, ...rest } = readFavoritePrices();
  writeFavoritePrices(rest);
};

export const clearFavoritePrices = () => writeFavoritePrices({});
