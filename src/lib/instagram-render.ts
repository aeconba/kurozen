"use client";

import { withBase } from "./base-path";
import { priceDrop } from "./domain";
import { resultLabel } from "./inspection";
import { FORMATS, keyFacts, reportCounts, type Fact, type StudioFormat } from "./instagram";
import { formatDate, formatPrice } from "./labels";
import { ditherToBytes } from "./dither";
import { imageHasTransparency } from "./photo-alpha";
import { site } from "./site-config";
import type { Listing } from "./types";

/**
 * Draws the Instagram Stüdyosu images on a canvas. Same look as the site: near-black ground, white type,
 * Montserrat headings, Inter text, the eagle mark and the KUROZEN GEAR lockup unchanged. No slogan.
 *
 * One rule throughout: say each thing once. The title and price are on the cover (and on a single Teknik image); the
 * other carousel slides carry only a small label. Cut-out (transparent) product photos stand whole on a lit stage;
 * ordinary photos fill their frame.
 */

export type StudioSlide = "vitrin" | "teknik" | "kampanya" | "satildi" | "rapor" | "fotograflar" | "iletisim";

export type RenderInput = {
  listing: Listing;
  format: StudioFormat;
  slide: StudioSlide;
  /** Photo addresses the page can load, cover first. */
  photos: string[];
  /** Story only: the cover with two more photos under it. */
  collage?: boolean;
  /** Part of a carousel: slides after the cover leave out what the cover already says. */
  series?: boolean;
  now: Date;
};

const DISPLAY = '"Montserrat Variable", Montserrat, system-ui, sans-serif';
const TEXT = '"Inter Variable", Inter, system-ui, sans-serif';
const BG = "#0a0a0a";
const PANEL = "#141414";
const FG = "#ffffff";
const SOFT = "#e5e5e5";
const MUTED = "#a3a3a3";
const SUBTLE = "#8a8a8a";
const LEFT = 72;

type Ctx = CanvasRenderingContext2D;

const images = new Map<string, Promise<HTMLImageElement>>();
const loadImage = (src: string) => {
  const cached = images.get(src);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => {
      images.delete(src);
      reject(new Error("Fotoğraf yüklenemedi."));
    };
    image.src = src;
  });
  images.set(src, promise);
  return promise;
};

const drawCover = (ctx: Ctx, image: HTMLImageElement, x: number, y: number, w: number, h: number, radius = 0) => {
  const iw = image.naturalWidth || w;
  const ih = image.naturalHeight || h;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.save();
  if (radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
  }
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
};

/** Breaks text into at most `maxLines` lines that fit `width`; the last line ends with … when cut. */
export const wrap = (ctx: Ctx, text: string, width: number, maxLines: number) => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  // Avoid leaving one short word alone on the last line ("RTX 3070 8 / GB").
  const lastLine = lines[lines.length - 1] ?? "";
  const previous = lines[lines.length - 2];
  if (lines.length <= maxLines && previous && !lastLine.includes(" ") && previous.includes(" ")) {
    const moved = previous.slice(previous.lastIndexOf(" ") + 1);
    const candidate = `${moved} ${lastLine}`;
    if (ctx.measureText(candidate).width <= width) {
      lines[lines.length - 2] = previous.slice(0, previous.lastIndexOf(" "));
      lines[lines.length - 1] = candidate;
    }
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? "";
  while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
};

const fit = (ctx: Ctx, text: string, width: number) => wrap(ctx, text, width, 1)[0] ?? "";

const spaced = (ctx: Ctx, value: string) => {
  if ("letterSpacing" in ctx) ctx.letterSpacing = value;
};

type PillStyle = "light" | "dark" | "outline";
const pill = (ctx: Ctx, text: string, x: number, y: number, style: PillStyle, size = 26) => {
  ctx.font = `700 ${size}px ${DISPLAY}`;
  const height = Math.round(size * 2);
  const w = ctx.measureText(text).width + size * 1.7;
  ctx.beginPath();
  ctx.roundRect(x, y, w, height, height / 2);
  if (style === "outline") {
    ctx.strokeStyle = "#404040";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.fillStyle = style === "dark" ? BG : FG;
    ctx.fill();
  }
  ctx.fillStyle = style === "light" ? BG : FG;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.85, y + height / 2 + 1);
  ctx.textBaseline = "alphabetic";
  return w;
};


/** Where Instagram's own buttons cover a story: keep text out of the top and bottom bands. */
const safe = (format: StudioFormat) => (format === "hikaye" ? { top: 230, bottom: 230 } : { top: 0, bottom: 0 });

/** A hairline that fades out at both ends. */
const rule = (ctx: Ctx, x: number, y: number, w: number) => {
  const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
  gradient.addColorStop(0, "rgba(255,255,255,0)");
  gradient.addColorStop(0.12, "rgba(255,255,255,0.14)");
  gradient.addColorStop(0.88, "rgba(255,255,255,0.14)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, 2);
};

/** Fixed (seeded) grain so every render of the same card is identical. */
let grainTile: HTMLCanvasElement | null = null;
const grain = () => {
  if (grainTile) return grainTile;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 160;
  const g = tile.getContext("2d");
  if (!g) return tile;
  const data = g.createImageData(160, 160);
  let seed = 20260;
  for (let i = 0; i < data.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = (seed / 2147483647) * 255;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  grainTile = tile;
  return tile;
};

/** Gray level of the ground (#0a0a0a). */
const BG_LEVEL = 10;

/**
 * The ground: near-black with a soft light from the top and a vignette. Nothing else behind the content.
 * Worked out per pixel and dithered: a canvas gradient this dark rounds to a handful of gray steps,
 * which show as rings (more so after Instagram compresses the image).
 */
const backdrop = (ctx: Ctx, width: number, height: number) => {
  const levels = new Float32Array(width * height);
  const lightX = width * 0.5;
  const lightY = -height * 0.1;
  const lightRadius = height * 0.9;
  const inner = Math.min(width, height) * 0.38;
  const outer = Math.max(width, height) * 0.8;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - lightX, y - lightY) / lightRadius;
      const light = d < 0.5 ? 0.07 - (0.07 - 0.018) * (d / 0.5) : d < 1 ? 0.018 * (1 - (d - 0.5) / 0.5) : 0;
      const v = Math.min(1, Math.max(0, (Math.hypot(x - width / 2, y - height / 2) - inner) / (outer - inner)));
      levels[y * width + x] = (BG_LEVEL + (255 - BG_LEVEL) * light) * (1 - 0.5 * v);
    }
  }
  const gray = ditherToBytes(levels, 7);
  const image = ctx.createImageData(width, height);
  for (const [i, level] of gray.entries()) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = level;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
};

/**
 * The soft light behind a cut-out product, as a w×h layer of white with a dithered alpha, so its
 * spread stays smooth instead of stepping into rings. It fades to nothing inside the box.
 */
const spotlight = (w: number, h: number) => {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const lc = layer.getContext("2d");
  if (!lc) return layer;
  const radius = Math.min(width, height) / 2;
  const alpha = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2) / radius;
      alpha[y * width + x] = t < 1 ? 255 * 0.12 * Math.pow(1 - t, 1.4) : 0;
    }
  }
  const bytes = ditherToBytes(alpha, 11);
  const image = lc.createImageData(width, height);
  for (const [i, value] of bytes.entries()) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255;
    image.data[i * 4 + 3] = value;
  }
  lc.putImageData(image, 0, 0);
  return layer;
};

/** Fine grain over the whole card, so the dark gradients do not band. */
const finish = (ctx: Ctx, width: number, height: number) => {
  const pattern = ctx.createPattern(grain(), "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = 0.03;
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
};

/** Text with a faint white glow behind it (the price). */
const glowText = (ctx: Ctx, text: string, x: number, y: number, strength = 0.16) => {
  const blur = 40;
  const margin = blur * 2;
  const metrics = ctx.measureText(text);
  const left = Math.ceil(metrics.actualBoundingBoxLeft) + margin;
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent) + margin;
  const layer = document.createElement("canvas");
  layer.width = Math.ceil(metrics.actualBoundingBoxRight) + left + margin;
  layer.height = ascent + Math.ceil(metrics.actualBoundingBoxDescent) + margin;
  const lc = layer.getContext("2d");
  if (lc && layer.width > 0 && layer.height > 0) {
    // The glow is drawn at full strength, then faded with a dithered alpha: a faint shadow drawn
    // directly rounds to a few gray steps and shows as rings around the price.
    lc.font = ctx.font;
    lc.fillStyle = "#fff";
    lc.shadowColor = "#fff";
    lc.shadowBlur = blur;
    lc.fillText(text, left, ascent);
    const image = lc.getImageData(0, 0, layer.width, layer.height);
    const alpha = new Float32Array(layer.width * layer.height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = (image.data[i * 4 + 3] ?? 0) * strength;
    for (const [i, value] of ditherToBytes(alpha, 5).entries()) {
      image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255;
      image.data[i * 4 + 3] = value;
    }
    lc.putImageData(image, 0, 0);
    ctx.drawImage(layer, x - left, y - ascent);
  }
  ctx.fillText(text, x, y);
};

/** Largest size from `size` down to `min` at which `text` fits `width`; cut with … below that. */
const fitSize = (ctx: Ctx, text: string, width: number, size: number, min: number, font: (px: number) => string) => {
  let px = size;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > width) {
    px -= 1;
    ctx.font = font(px);
  }
  return fit(ctx, text, width);
};

/** The heading of a carousel slide after the cover ("Teknik Özellikler"), in place of the listing's title. */
const slideTitle = (ctx: Ctx, text: string, y: number) => {
  ctx.fillStyle = FG;
  ctx.font = `800 64px ${DISPLAY}`;
  ctx.fillText(text, LEFT, y);
};

const footer = async (ctx: Ctx, width: number, top: number) => {
  rule(ctx, LEFT, top, width - LEFT * 2);
  // Same lockup as the site: eagle mark, then "KUROZEN" heavy and "GEAR" light with wide tracking.
  const logoHeight = 46;
  let textLeft = LEFT;
  try {
    const mark = await loadImage(withBase("/brand/mark-white.webp"));
    const markWidth = (mark.naturalWidth / mark.naturalHeight) * logoHeight;
    ctx.drawImage(mark, LEFT, top + 42, markWidth, logoHeight);
    textLeft = LEFT + markWidth + 16;
  } catch {
    // Without the mark the name alone still identifies the shop.
  }
  const baseline = top + 76;
  ctx.fillStyle = FG;
  spaced(ctx, "6px");
  ctx.font = `800 28px ${DISPLAY}`;
  ctx.fillText("KUROZEN", textLeft, baseline);
  const kurozenWidth = ctx.measureText("KUROZEN").width;
  ctx.font = `300 28px ${DISPLAY}`;
  ctx.fillText("GEAR", textLeft + kurozenWidth + 12, baseline);
  spaced(ctx, "0px");
  // The post sits on the shop's own account, so the handle is already above it; the site address is enough.
  ctx.font = `500 28px ${TEXT}`;
  ctx.fillStyle = SOFT;
  ctx.textAlign = "right";
  ctx.fillText(site.domain, width - LEFT, baseline);
  ctx.textAlign = "left";
};

const FOOTER = 132;

const tryImage = async (src: string | undefined) => {
  if (!src) return null;
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
};

/** A cut-out product on a stage: a soft light behind it, the product whole, a contact shadow under it. */
const drawCutout = (ctx: Ctx, image: HTMLImageElement, x: number, y: number, w: number, h: number) => {
  const cx = x + w / 2;
  ctx.drawImage(spotlight(w, h), x, y, w, h);
  const pad = Math.min(w, h) * 0.06;
  const scale = Math.min((w - pad * 2) / image.naturalWidth, (h - pad * 2.6) / image.naturalHeight);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  const bottom = y + pad + (h - pad * 2.6 + dh) / 2;
  ctx.save();
  ctx.translate(cx, bottom);
  ctx.scale(1, 0.09);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, dw * 0.58);
  shadow.addColorStop(0, "rgba(0,0,0,0.75)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, 0, dw * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(image, cx - dw / 2, bottom - dh, dw, dh);
};

const isCutout = (image: HTMLImageElement) => imageHasTransparency(image);

/** A framed photo: a cut-out on its own panel, an ordinary photo filling the frame. An empty panel when missing. */
const photoBox = async (ctx: Ctx, src: string | undefined, x: number, y: number, w: number, h: number, radius = 24) => {
  const image = await tryImage(src);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.clip();
  if (image && isCutout(image)) drawCutout(ctx, image, x, y, w, h);
  else if (image) drawCover(ctx, image, x, y, w, h);
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, h - 2, radius);
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  ctx.stroke();
};

/** The cover photo across the top: a cut-out stands on the stage, a photo fills the band and melts into the ground. */
const heroPhoto = async (ctx: Ctx, input: RenderInput, width: number, height: number) => {
  const { listing, format } = input;
  const first = await tryImage(input.photos[0]);
  if (!first) return;
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const lc = layer.getContext("2d");
  if (!lc) return;
  const collage = format === "hikaye" && input.collage && input.photos.length >= 3;
  if (collage) {
    const main = Math.round(height * 0.66);
    const half = (width - 8) / 2;
    const draw = async (src: string | undefined, x: number, y: number, w: number, h: number) => {
      const image = await tryImage(src);
      if (image && isCutout(image)) drawCutout(lc, image, x, y, w, h);
      else if (image) drawCover(lc, image, x, y, w, h);
    };
    await draw(input.photos[0], 0, 0, width, main);
    await draw(input.photos[1], 0, main + 8, half, height - main - 8);
    await draw(input.photos[2], half + 8, main + 8, half, height - main - 8);
  } else if (isCutout(first)) {
    // A cut-out has no edge to hide: it stands whole on the stage, unmasked.
    const top = safe(format).top + 40;
    ctx.save();
    if (listing.status === "satildi") ctx.globalAlpha = 0.55;
    drawCutout(ctx, first, LEFT, top, width - LEFT * 2, height - top);
    ctx.restore();
    return;
  } else {
    drawCover(lc, first, 0, 0, width, height);
  }
  if (listing.status === "satildi") {
    lc.fillStyle = "rgba(10,10,10,0.45)";
    lc.fillRect(0, 0, width, height);
  }
  // The lower edge melts into the ground (no hard line under the photo).
  const size = Math.min(320, height * 0.35);
  const mask = lc.createLinearGradient(0, height - size, 0, height);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  lc.globalCompositeOperation = "destination-in";
  lc.fillStyle = mask;
  lc.fillRect(0, 0, width, height);
  ctx.drawImage(layer, 0, 0);
};

/** The sample label (demo listings only) and a slide's own pill such as "FİYAT DÜŞTÜ", top left. */
const badges = (ctx: Ctx, input: RenderInput, extra?: string) => {
  const top = safe(input.format).top + 56;
  let x = LEFT;
  if (input.listing.isSample) x += pill(ctx, "ÖRNEK İLAN", x, top, "light") + 14;
  if (extra) pill(ctx, extra, x, top, "light");
};
const badgeRoom = (input: RenderInput, extra = false) => (input.listing.isSample || extra ? 96 : 0);

/** Up to three key facts side by side, split by hairlines: label over value, no boxes. */
const factStrip = (ctx: Ctx, facts: Fact[], top: number, width: number) => {
  const shown = facts.slice(0, 3);
  if (shown.length === 0) return top;
  const gap = 36;
  const columnWidth = (width - LEFT * 2 - gap * (shown.length - 1)) / shown.length;
  // One value size for the whole strip: the size at which the longest value still fits.
  let size = 34;
  for (const fact of shown) {
    ctx.font = `700 ${size}px ${DISPLAY}`;
    while (size > 24 && ctx.measureText(fact.value).width > columnWidth) {
      size -= 1;
      ctx.font = `700 ${size}px ${DISPLAY}`;
    }
  }
  for (const [index, fact] of shown.entries()) {
    const x = LEFT + index * (columnWidth + gap);
    if (index > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(x - gap / 2, top, 2, 88);
    }
    ctx.fillStyle = SUBTLE;
    ctx.font = `600 21px ${DISPLAY}`;
    spaced(ctx, "3px");
    ctx.fillText(fit(ctx, fact.label.toLocaleUpperCase("tr"), columnWidth), x, top + 26);
    spaced(ctx, "0px");
    ctx.fillStyle = FG;
    ctx.font = `700 ${size}px ${DISPLAY}`;
    ctx.fillText(fit(ctx, fact.value, columnWidth), x, top + 76);
  }
  return top + 88;
};

/** Spec rows that fill the room between `top` and `bottom`: taller and larger when there are few. */
const specTable = (ctx: Ctx, facts: Fact[], top: number, bottom: number, width: number) => {
  if (facts.length === 0) return top;
  const room = bottom - top;
  const rowHeight = Math.max(62, Math.min(100, room / facts.length));
  const rows = facts.slice(0, Math.max(1, Math.floor(room / rowHeight)));
  const size = Math.round(Math.max(27, Math.min(34, rowHeight * 0.36)));
  const labelWidth = (width - LEFT * 2) * 0.36;
  let y = top;
  for (const fact of rows) {
    const baseline = y + rowHeight / 2 + size * 0.36;
    ctx.fillStyle = SUBTLE;
    ctx.font = `400 ${size}px ${TEXT}`;
    ctx.fillText(fit(ctx, fact.label, labelWidth - 24), LEFT, baseline);
    ctx.fillStyle = FG;
    ctx.textAlign = "right";
    const value = fitSize(ctx, fact.value, width - LEFT * 2 - labelWidth, size, 22, (px) => `600 ${px}px ${TEXT}`);
    ctx.fillText(value, width - LEFT, baseline);
    ctx.textAlign = "left";
    y += rowHeight;
    rule(ctx, LEFT, y - 1, width - LEFT * 2);
  }
  return y;
};

/** Title lines from `y` (first baseline); returns the last baseline. */
const titleBlock = (ctx: Ctx, title: string, y: number, width: number, size: number, maxLines: number) => {
  ctx.fillStyle = FG;
  ctx.font = `700 ${size}px ${DISPLAY}`;
  const lines = wrap(ctx, title, width, maxLines);
  for (const [index, line] of lines.entries()) ctx.fillText(line, LEFT, y + index * Math.round(size * 1.18));
  return y + (lines.length - 1) * Math.round(size * 1.18);
};

/** Vitrin and Fiyat düştü (the cover): the product, what it is, the price and three key facts. */
const showcase = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const campaign = input.slide === "kampanya" ? priceDrop(listing, input.now) : null;
  const facts = keyFacts(listing, 12);
  const textWidth = width - LEFT * 2;

  if (input.photos.length === 0) {
    // Text first: what it is and the price up top, then the details filling the card.
    let y = safe(format).top + badgeRoom(input, Boolean(campaign)) + 130;
    badges(ctx, input, campaign ? "FİYAT DÜŞTÜ" : undefined);
    y = titleBlock(ctx, listing.title, y, textWidth, 64, 3);
    y = priceBlock(ctx, listing, campaign, y);
    specTable(ctx, facts, y + 64, footerTop - 40, width);
    return;
  }

  // The text block is measured from the footer up, so the photo takes all the room that is left.
  ctx.font = `700 54px ${DISPLAY}`;
  const titleLines = wrap(ctx, listing.title, textWidth, 2).length;
  const stripHeight = facts.length > 0 ? 88 + 48 : 0;
  const textHeight = 64 + (titleLines - 1) * 64 + (campaign ? 62 : 0) + 108 + stripHeight + 44;
  const photoHeight = Math.max(380, footerTop - textHeight);
  await heroPhoto(ctx, input, width, photoHeight);
  badges(ctx, input, campaign ? "FİYAT DÜŞTÜ" : undefined);

  let y = titleBlock(ctx, listing.title, photoHeight + 64 - 40, textWidth, 54, 2);
  y = priceBlock(ctx, listing, campaign, y);
  if (facts.length > 0) factStrip(ctx, facts, y + 48, width);
};

/** The old price struck through (Fiyat düştü), then the price large; returns its baseline. */
const priceBlock = (ctx: Ctx, listing: Listing, campaign: { from: number; to: number } | null, y: number) => {
  if (campaign) {
    y += 62;
    ctx.font = `600 40px ${DISPLAY}`;
    ctx.fillStyle = SUBTLE;
    const old = formatPrice(campaign.from);
    ctx.fillText(old, LEFT, y);
    const oldWidth = ctx.measureText(old).width;
    ctx.fillRect(LEFT, y - 14, oldWidth, 4);
    const percent = Math.round((1 - campaign.to / campaign.from) * 100);
    if (percent >= 1) pill(ctx, `%${percent} İNDİRİM`, LEFT + oldWidth + 22, y - 40, "light", 22);
  }
  y += 108;
  ctx.fillStyle = FG;
  ctx.font = `800 100px ${DISPLAY}`;
  glowText(ctx, formatPrice(listing.price), LEFT, y);
  return y;
};

/**
 * Satıldı: the product (dimmed), a large SATILDI, the title and one line asking for what they look for. No price: the
 * listing's price is not always what it sold for.
 */
const soldCard = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const textWidth = width - LEFT * 2;
  const stamp = (y: number) => {
    ctx.fillStyle = FG;
    ctx.font = `800 150px ${DISPLAY}`;
    glowText(ctx, fit(ctx, "SATILDI", textWidth), LEFT, y, 0.14);
  };
  const ask = (y: number) => {
    ctx.font = `400 34px ${TEXT}`;
    ctx.fillStyle = SOFT;
    ctx.fillText(fit(ctx, "Benzerini arıyorsan DM at, bulunca haber verelim.", textWidth), LEFT, y);
  };

  if (input.photos.length === 0) {
    // Text only: the block sits in the middle of the card.
    ctx.font = `700 64px ${DISPLAY}`;
    const lines = wrap(ctx, listing.title, textWidth, 3).length;
    const top = safe(format).top + badgeRoom(input);
    const blockHeight = 110 + 110 + (lines - 1) * 76 + 80;
    let y = top + Math.max(120, (footerTop - top - blockHeight) / 2) + 110;
    badges(ctx, input);
    stamp(y);
    y = titleBlock(ctx, listing.title, y + 110, textWidth, 64, 3);
    ask(y + 80);
    return;
  }

  // Measured from the footer up, as on Vitrin, so the photo takes the rest of the card.
  ctx.font = `700 54px ${DISPLAY}`;
  const titleLines = wrap(ctx, listing.title, textWidth, 2).length;
  const textHeight = 70 + 88 + (titleLines - 1) * 64 + 72 + 56;
  const photoHeight = Math.max(380, footerTop - textHeight);
  await heroPhoto(ctx, input, width, photoHeight);
  badges(ctx, input);
  let y = photoHeight + 70;
  stamp(y);
  y = titleBlock(ctx, listing.title, y + 88, textWidth, 54, 2);
  ask(y + 72);
};

/** Teknik: on its own, the title, price and a small photo over the details; in a carousel, only the details. */
const technical = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const facts = keyFacts(listing, 20);
  let top: number;
  if (input.series) {
    top = safe(format).top + badgeRoom(input) + 120;
    badges(ctx, input);
    slideTitle(ctx, "Teknik Özellikler", top);
    top += 52;
  } else {
    const start = safe(format).top + badgeRoom(input) + 72;
    badges(ctx, input);
    const thumb = format === "kare" ? 200 : 240;
    const hasPhoto = input.photos.length > 0;
    if (hasPhoto) await photoBox(ctx, input.photos[0], width - LEFT - thumb, start, thumb, thumb, 28);
    const textWidth = width - LEFT * 2 - (hasPhoto ? thumb + 40 : 0);
    let y = titleBlock(ctx, listing.title, start + 50, textWidth, 50, format === "kare" ? 2 : 3);
    y += 92;
    ctx.fillStyle = FG;
    ctx.font = `800 76px ${DISPLAY}`;
    glowText(ctx, formatPrice(listing.price), LEFT, y);
    top = Math.max(y + 52, hasPhoto ? start + thumb + 48 : 0);
  }
  rule(ctx, LEFT, top, width - LEFT * 2);
  specTable(ctx, facts, top + 2, footerTop - 40, width);
};

/** Kontrol raporu: how many checks passed, who checked and when, then each check with its result. */
const report = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const inspection = listing.inspection;
  let y = safe(format).top + badgeRoom(input) + 120;
  badges(ctx, input);
  slideTitle(ctx, "Kontrol Raporu", y);
  if (!inspection) return;
  const counts = reportCounts(inspection);
  ctx.font = `500 28px ${TEXT}`;
  ctx.fillStyle = MUTED;
  y += 58;
  ctx.fillText(fit(ctx, `${counts.ok}/${counts.total} kontrol sorunsuz · ${inspection.checkedBy} · ${formatDate(inspection.checkedAt)}`, width - LEFT * 2), LEFT, y);
  y += 40;
  rule(ctx, LEFT, y, width - LEFT * 2);
  const colors = { ok: FG, note: "#fbbf24", fail: "#f87171" } as const;
  for (const item of inspection.items) {
    const rowHeight = item.value ? 98 : 70;
    if (y + rowHeight > footerTop - 32) break;
    ctx.beginPath();
    ctx.arc(LEFT + 8, y + 36, 7, 0, Math.PI * 2);
    ctx.fillStyle = colors[item.result];
    ctx.fill();
    ctx.font = `600 29px ${TEXT}`;
    ctx.fillStyle = SOFT;
    ctx.fillText(fit(ctx, item.label, width - LEFT * 2 - 250), LEFT + 32, y + 46);
    ctx.font = `700 25px ${DISPLAY}`;
    ctx.fillStyle = colors[item.result];
    ctx.textAlign = "right";
    ctx.fillText(resultLabel[item.result], width - LEFT, y + 46);
    ctx.textAlign = "left";
    if (item.value) {
      ctx.font = `400 25px ${TEXT}`;
      ctx.fillStyle = SUBTLE;
      ctx.fillText(fit(ctx, item.value, width - LEFT * 2 - 32), LEFT + 32, y + 82);
    }
    y += rowHeight;
    rule(ctx, LEFT, y, width - LEFT * 2);
  }
};

/** The photos the cover did not show, nothing else: one large, two stacked, one large and two small, or a 2×2 grid. */
const gallery = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { format } = input;
  const rest = input.photos.slice(1, 5);
  const shown = rest.length > 0 ? rest : input.photos.slice(0, 1);
  const top = safe(format).top + badgeRoom(input) + 72;
  const bottom = footerTop - 40;
  const gap = 16;
  const w = width - LEFT * 2;
  const h = bottom - top;
  const half = (w - gap) / 2;
  const halfH = (h - gap) / 2;
  if (shown.length === 1) {
    await photoBox(ctx, shown[0], LEFT, top, w, h);
  } else if (shown.length === 2) {
    await photoBox(ctx, shown[0], LEFT, top, w, halfH);
    await photoBox(ctx, shown[1], LEFT, top + halfH + gap, w, halfH);
  } else if (shown.length === 3) {
    await photoBox(ctx, shown[0], LEFT, top, w, halfH);
    await photoBox(ctx, shown[1], LEFT, top + halfH + gap, half, halfH);
    await photoBox(ctx, shown[2], LEFT + half + gap, top + halfH + gap, half, halfH);
  } else {
    for (const [index, src] of shown.entries()) {
      await photoBox(ctx, src, LEFT + (index % 2) * (half + gap), top + Math.floor(index / 2) * (halfH + gap), half, halfH);
    }
  }
  badges(ctx, input);
};

/** The closing slide: one question and where to write. The logo and address are in the footer already. */
const contact = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  badges(ctx, input);
  const sold = listing.status === "satildi";
  const headline = sold ? "Benzerini mi arıyorsun?" : "İlgileniyor musun?";
  const line = sold ? "Aradığın ürünü DM ile yaz, bulunca haber verelim." : "Soruların ve görme randevusu için DM at.";
  const blockHeight = 84 + 70 + 56 + 60;
  let y = safe(format).top + (footerTop - safe(format).top - blockHeight) / 2 + 70;
  ctx.fillStyle = FG;
  ctx.font = `800 84px ${DISPLAY}`;
  glowText(ctx, fit(ctx, headline, width - LEFT * 2), LEFT, y, 0.12);
  y += 70;
  ctx.font = `400 36px ${TEXT}`;
  ctx.fillStyle = SOFT;
  ctx.fillText(fit(ctx, line, width - LEFT * 2), LEFT, y);
  y += 48;
  pill(ctx, `DM: @${site.instagram.handle}`, LEFT, y, "light", 28);
};

/** Draws one image and returns it as a PNG. */
export const renderStudio = async (input: RenderInput): Promise<Blob> => {
  await Promise.all([
    document.fonts.load(`700 60px ${DISPLAY}`),
    document.fonts.load(`800 100px ${DISPLAY}`),
    document.fonts.load(`600 30px ${DISPLAY}`),
    document.fonts.load(`300 30px ${DISPLAY}`),
    document.fonts.load(`400 30px ${TEXT}`),
    document.fonts.load(`500 30px ${TEXT}`),
    document.fonts.load(`600 30px ${TEXT}`),
  ]).catch(() => undefined);

  const { width, height } = FORMATS[input.format];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bu tarayıcı görsel oluşturmayı desteklemiyor.");
  backdrop(ctx, width, height);
  const footerTop = height - FOOTER - safe(input.format).bottom;

  switch (input.slide) {
    case "vitrin":
    case "kampanya":
      await showcase(ctx, input, width, footerTop);
      break;
    case "satildi":
      await soldCard(ctx, input, width, footerTop);
      break;
    case "teknik":
      await technical(ctx, input, width, footerTop);
      break;
    case "rapor":
      await report(ctx, input, width, footerTop);
      break;
    case "fotograflar":
      await gallery(ctx, input, width, footerTop);
      break;
    case "iletisim":
      await contact(ctx, input, width, footerTop);
      break;
  }
  await footer(ctx, width, footerTop);
  finish(ctx, width, height);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Görsel oluşturulamadı."))), "image/png"),
  );
};

/** File name like kurozen-rtx-3070-8-gb-hikaye.png */
export const studioFileName = (listing: Listing, suffix = "") =>
  `kurozen-${listing.title
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)}${suffix ? `-${suffix}` : ""}.png`;
