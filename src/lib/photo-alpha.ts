/**
 * Transparent listing photos (cut-out products) are shown without the dark photo stage behind them,
 * so they sit on whatever the page, card or viewer behind them is.
 */

/** Alpha below this counts as see-through; JPEG/WebP edge noise stays above it. */
const SEE_THROUGH = 250;

/** True when at least 0.5% of the pixels (at least one) are see-through, read from RGBA data. */
export const hasTransparency = (rgba: Uint8ClampedArray): boolean => {
  const total = rgba.length / 4;
  const needed = Math.max(1, Math.ceil(total * 0.005));
  let found = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i]! < SEE_THROUGH && ++found >= needed) return true;
  }
  return false;
};

/** Encoding for browsers that cannot write WebP (Safari): JPEG would turn a cut-out's background black. */
export const fallbackPhotoType = (rgba: Uint8ClampedArray): "image/png" | "image/jpeg" =>
  hasTransparency(rgba) ? "image/png" : "image/jpeg";

const seen = new Map<string, boolean>();

/** Samples a loaded image at 64 px; remembers the answer per source. False when the pixels cannot be read. */
export const imageHasTransparency = (img: HTMLImageElement): boolean => {
  const key = img.currentSrc || img.src;
  const known = seen.get(key);
  if (known !== undefined) return known;
  let result = false;
  try {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context && img.naturalWidth > 0) {
      context.drawImage(img, 0, 0, size, size);
      result = hasTransparency(context.getImageData(0, 0, size, size).data);
    }
  } catch {
    result = false; // a cross-origin image cannot be read; keep the stage
  }
  seen.set(key, result);
  return result;
};
