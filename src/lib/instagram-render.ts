"use client";

import { withBase } from "./base-path";
import { priceDrop } from "./domain";
import { hasReport, resultLabel, warrantyLabel } from "./inspection";
import { FORMATS, keyFacts, reportCounts, statusBand, type StudioFormat } from "./instagram";
import { categoryLabel, conditionLabel, formatDate, formatPrice } from "./labels";
import { site } from "./site-config";
import type { Listing } from "./types";

/**
 * Draws the Instagram Stüdyosu images on a canvas. Same look as the site: near-black ground, white type,
 * Montserrat headings, Inter text, the eagle mark and the KUROZEN GEAR lockup unchanged. No slogan.
 */

export type StudioSlide = "vitrin" | "teknik" | "kampanya" | "rapor" | "fotograflar" | "iletisim";

export type RenderInput = {
  listing: Listing;
  format: StudioFormat;
  slide: StudioSlide;
  /** Photo addresses the page can load, cover first. */
  photos: string[];
  /** Story only: the cover with two more photos under it. */
  collage?: boolean;
  /** Carousel position, drawn as "2/5". */
  counter?: { index: number; total: number };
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
const LINE = "#262626";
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

const eyebrow = (ctx: Ctx, text: string, x: number, y: number, width: number) => {
  ctx.fillStyle = MUTED;
  ctx.font = `600 26px ${DISPLAY}`;
  spaced(ctx, "6px");
  ctx.fillText(fit(ctx, text.toLocaleUpperCase("tr"), width), x, y);
  spaced(ctx, "0px");
};

/** Where Instagram's own buttons cover a story: keep text out of the top and bottom bands. */
const safe = (format: StudioFormat) => (format === "hikaye" ? { top: 230, bottom: 230 } : { top: 0, bottom: 0 });

const footer = async (ctx: Ctx, width: number, top: number) => {
  ctx.fillStyle = LINE;
  ctx.fillRect(LEFT, top, width - LEFT * 2, 2);
  // Same lockup as the site: eagle mark, then "KUROZEN" heavy and "GEAR" light with wide tracking.
  const logoHeight = 50;
  let textLeft = LEFT;
  try {
    const mark = await loadImage(withBase("/brand/mark-white.webp"));
    const markWidth = (mark.naturalWidth / mark.naturalHeight) * logoHeight;
    ctx.drawImage(mark, LEFT, top + 40, markWidth, logoHeight);
    textLeft = LEFT + markWidth + 18;
  } catch {
    // Without the mark the name alone still identifies the shop.
  }
  const baseline = top + 77;
  ctx.fillStyle = FG;
  spaced(ctx, "6px");
  ctx.font = `800 30px ${DISPLAY}`;
  ctx.fillText("KUROZEN", textLeft, baseline);
  const kurozenWidth = ctx.measureText("KUROZEN").width;
  ctx.font = `300 30px ${DISPLAY}`;
  ctx.fillText("GEAR", textLeft + kurozenWidth + 14, baseline);
  spaced(ctx, "0px");
  ctx.font = `500 28px ${TEXT}`;
  ctx.fillStyle = "#d4d4d4";
  ctx.textAlign = "right";
  ctx.fillText(`${site.domain} · @${site.instagram.handle}`, width - LEFT, top + 62);
  ctx.fillStyle = SUBTLE;
  ctx.fillText(`Yalnızca ${site.serviceArea} içi`, width - LEFT, top + 100);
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

/** A photo box; an empty dark panel when the photo is missing. */
const photoBox = async (ctx: Ctx, src: string | undefined, x: number, y: number, w: number, h: number, radius = 0) => {
  const image = await tryImage(src);
  if (image) drawCover(ctx, image, x, y, w, h, radius);
  else {
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }
};

const fade = (ctx: Ctx, width: number, bottom: number, size: number) => {
  const gradient = ctx.createLinearGradient(0, bottom - size, 0, bottom);
  gradient.addColorStop(0, "rgba(10,10,10,0)");
  gradient.addColorStop(1, "rgba(10,10,10,1)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, bottom - size, width, size);
};

const hasBadges = (input: RenderInput) => input.listing.isSample || statusBand(input.listing) !== null || (input.counter?.total ?? 0) > 1;

/** Status and sample badges, and the carousel counter, in the top corners. */
const badges = (ctx: Ctx, input: RenderInput, width: number, extra?: string) => {
  const top = safe(input.format).top + 56;
  let x = LEFT - 16;
  const band = statusBand(input.listing);
  if (input.listing.isSample) x += pill(ctx, "ÖRNEK İLAN", x, top, "light") + 14;
  if (band) x += pill(ctx, band, x, top, band === "SATILDI" ? "dark" : "light") + 14;
  if (extra) pill(ctx, extra, x, top, "light");
  if (input.counter && input.counter.total > 1) {
    ctx.font = `700 24px ${DISPLAY}`;
    const text = `${input.counter.index}/${input.counter.total}`;
    const w = ctx.measureText(text).width + 40;
    ctx.fillStyle = "rgba(10,10,10,0.72)";
    ctx.beginPath();
    ctx.roundRect(width - LEFT + 16 - w, top, w, 52, 26);
    ctx.fill();
    ctx.fillStyle = FG;
    ctx.textBaseline = "middle";
    ctx.fillText(text, width - LEFT + 16 - w + 20, top + 27);
    ctx.textBaseline = "alphabetic";
  }
};

const factRows = (ctx: Ctx, facts: { label: string; value: string }[], y: number, limit: number, width: number) => {
  ctx.font = `400 30px ${TEXT}`;
  for (const fact of facts) {
    if (y + 46 > limit) break;
    y += 46;
    ctx.fillStyle = SUBTLE;
    ctx.fillText(fit(ctx, fact.label, 270), LEFT, y);
    ctx.fillStyle = SOFT;
    ctx.fillText(fit(ctx, fact.value, width - LEFT * 2 - 300), LEFT + 300, y);
  }
  return y;
};

/** Vitrin and Kampanya: the photo on top, then what it is, the price and a few facts. */
const showcase = async (ctx: Ctx, input: RenderInput, width: number, height: number, footerTop: number) => {
  const { listing, format } = input;
  const campaign = input.slide === "kampanya" ? priceDrop(listing, input.now) : null;
  const hasPhoto = input.photos.length > 0;
  // Without a photo the card is text first: the badges, then what it is, the price and more facts.
  const photoHeight = !hasPhoto ? safe(format).top + 200 : format === "hikaye" ? 1080 : format === "gonderi" ? 700 : 470;
  const collage = format === "hikaye" && input.collage && input.photos.length >= 3;
  if (!hasPhoto) {
    // Nothing to draw: the plain ground.
  } else if (collage) {
    const main = 780;
    await photoBox(ctx, input.photos[0], 0, 0, width, main);
    const half = (width - 8) / 2;
    await photoBox(ctx, input.photos[1], 0, main + 8, half, photoHeight - main - 8);
    await photoBox(ctx, input.photos[2], half + 8, main + 8, half, photoHeight - main - 8);
  } else {
    await photoBox(ctx, input.photos[0], 0, 0, width, photoHeight);
  }
  if (hasPhoto && listing.status === "satildi") {
    ctx.fillStyle = "rgba(10,10,10,0.45)";
    ctx.fillRect(0, 0, width, photoHeight);
  }
  if (hasPhoto) fade(ctx, width, photoHeight, collage ? 160 : 260);
  badges(ctx, input, width, campaign ? "FİYAT DÜŞTÜ" : undefined);

  const textWidth = width - LEFT * 2;
  let y = photoHeight + 20;
  eyebrow(ctx, `${categoryLabel[listing.category]} · ${conditionLabel[listing.condition]}`, LEFT, y, textWidth);

  ctx.fillStyle = FG;
  ctx.font = `700 58px ${DISPLAY}`;
  y += 78;
  const titleLines = wrap(ctx, listing.title, textWidth, hasPhoto ? 2 : 3);
  for (const [index, line] of titleLines.entries()) {
    ctx.fillText(line, LEFT, y);
    if (index < titleLines.length - 1) y += 70;
  }

  if (campaign) {
    y += 64;
    ctx.font = `600 44px ${DISPLAY}`;
    ctx.fillStyle = SUBTLE;
    const old = formatPrice(campaign.from);
    ctx.fillText(old, LEFT, y);
    const oldWidth = ctx.measureText(old).width;
    ctx.fillRect(LEFT, y - 15, oldWidth, 4);
    const percent = Math.round((1 - campaign.to / campaign.from) * 100);
    if (percent >= 1) pill(ctx, `%${percent} İNDİRİM`, LEFT + oldWidth + 24, y - 42, "light", 22);
    y += 104;
  } else {
    y += 120;
  }
  ctx.fillStyle = FG;
  ctx.font = `800 104px ${DISPLAY}`;
  ctx.fillText(formatPrice(listing.price), LEFT, y);

  const facts = keyFacts(listing, !hasPhoto ? 8 : format === "hikaye" ? 4 : 3);
  factRows(ctx, facts, y + 26, footerTop - 28, width);
  void height;
};

/** Teknik: a small photo, the title and price, then the details as a table and the trust chips. */
const technical = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const top = safe(format).top + (hasBadges(input) ? 140 : 72);
  const thumb = format === "kare" ? 200 : 260;
  const hasPhoto = input.photos.length > 0;
  if (hasPhoto) await photoBox(ctx, input.photos[0], width - LEFT - thumb, top, thumb, thumb, 28);
  const textWidth = width - LEFT * 2 - (hasPhoto ? thumb + 36 : 0);
  let y = top + 26;
  eyebrow(ctx, categoryLabel[listing.category], LEFT, y, textWidth);
  ctx.fillStyle = FG;
  ctx.font = `700 52px ${DISPLAY}`;
  y += 70;
  const lines = wrap(ctx, listing.title, textWidth, format === "kare" ? 2 : 3);
  for (const [index, line] of lines.entries()) {
    ctx.fillText(line, LEFT, y);
    if (index < lines.length - 1) y += 62;
  }
  y += 96;
  ctx.font = `800 76px ${DISPLAY}`;
  ctx.fillText(formatPrice(listing.price), LEFT, y);
  badges(ctx, { ...input, format }, width);

  y = Math.max(y + 56, hasPhoto ? top + thumb + 56 : 0);
  // Chips go right under the table; the room left for rows keeps them above the footer.
  const chipsLimit = footerTop - 104;
  const rowHeight = format === "kare" ? 60 : 68;
  const facts = keyFacts(listing, 20);
  ctx.font = `400 30px ${TEXT}`;
  for (const fact of facts) {
    if (y + rowHeight > chipsLimit - 16) break;
    ctx.fillStyle = LINE;
    ctx.fillRect(LEFT, y, width - LEFT * 2, 2);
    const baseline = y + rowHeight / 2 + 12;
    ctx.fillStyle = SUBTLE;
    ctx.textAlign = "left";
    ctx.fillText(fit(ctx, fact.label, 360), LEFT, baseline);
    ctx.fillStyle = FG;
    ctx.textAlign = "right";
    ctx.fillText(fit(ctx, fact.value, width - LEFT * 2 - 400), width - LEFT, baseline);
    ctx.textAlign = "left";
    y += rowHeight;
  }
  if (facts.length > 0) {
    ctx.fillStyle = LINE;
    ctx.fillRect(LEFT, y, width - LEFT * 2, 2);
  }

  const chips = [
    `Kondisyon: ${conditionLabel[listing.condition]}`,
    ...(warrantyLabel(listing.kzWarrantyDays) ? [warrantyLabel(listing.kzWarrantyDays)!] : []),
    ...(listing.inspection && hasReport(listing) ? [`Kontrol raporu: ${reportCounts(listing.inspection).total} kontrol`] : []),
    ...(listing.hasBox ? ["Kutulu"] : []),
    ...(listing.hasInvoice ? ["Faturalı"] : []),
  ];
  const chipsTop = Math.min(y + 24, chipsLimit);
  let x = LEFT;
  for (const chip of chips) {
    ctx.font = `700 22px ${DISPLAY}`;
    const w = ctx.measureText(chip).width + 22 * 1.7;
    if (x + w > width - LEFT) break;
    x += pill(ctx, chip, x, chipsTop + 14, "outline", 22) + 12;
  }
};

/** Kontrol raporu: who checked it and when, then each check with its result. */
const report = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const inspection = listing.inspection;
  let y = safe(format).top + (hasBadges(input) ? 160 : 100);
  badges(ctx, input, width);
  eyebrow(ctx, listing.title, LEFT, y, width - LEFT * 2);
  ctx.fillStyle = FG;
  ctx.font = `800 72px ${DISPLAY}`;
  y += 92;
  ctx.fillText("Kontrol Raporu", LEFT, y);
  if (!inspection) return;
  const counts = reportCounts(inspection);
  ctx.font = `400 30px ${TEXT}`;
  ctx.fillStyle = MUTED;
  y += 58;
  ctx.fillText(fit(ctx, `${inspection.checkedBy} · ${formatDate(inspection.checkedAt)} · ${counts.total} kontrol, ${counts.ok} sorunsuz`, width - LEFT * 2), LEFT, y);
  y += 44;
  const colors = { ok: FG, note: "#fbbf24", fail: "#f87171" } as const;
  for (const item of inspection.items) {
    const tall = Boolean(item.value);
    const rowHeight = tall ? 96 : 66;
    if (y + rowHeight > footerTop - 24) break;
    ctx.fillStyle = LINE;
    ctx.fillRect(LEFT, y, width - LEFT * 2, 2);
    ctx.font = `600 30px ${TEXT}`;
    ctx.fillStyle = SOFT;
    ctx.fillText(fit(ctx, item.label, width - LEFT * 2 - 220), LEFT, y + 44);
    ctx.font = `700 26px ${DISPLAY}`;
    ctx.fillStyle = colors[item.result];
    ctx.textAlign = "right";
    ctx.fillText(resultLabel[item.result], width - LEFT, y + 44);
    ctx.textAlign = "left";
    if (item.value) {
      ctx.font = `400 26px ${TEXT}`;
      ctx.fillStyle = SUBTLE;
      ctx.fillText(fit(ctx, item.value, width - LEFT * 2), LEFT, y + 80);
    }
    y += rowHeight;
  }
};

/** More photos: two stacked, one large and two small, or a 2×2 grid. */
const gallery = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing, format } = input;
  const rest = input.photos.slice(1, 5);
  const shown = rest.length >= 2 ? rest : input.photos.slice(0, 4);
  let y = safe(format).top + (hasBadges(input) ? 160 : 80);
  eyebrow(ctx, `${categoryLabel[listing.category]} · Fotoğraflar`, LEFT, y, width - LEFT * 2);
  ctx.fillStyle = FG;
  ctx.font = `700 52px ${DISPLAY}`;
  y += 70;
  ctx.fillText(fit(ctx, listing.title, width - LEFT * 2), LEFT, y);
  const top = y + 44;
  const bottom = footerTop - 36;
  const gap = 16;
  const w = width - LEFT * 2;
  const h = bottom - top;
  const half = (w - gap) / 2;
  const halfH = (h - gap) / 2;
  if (shown.length <= 2) {
    await photoBox(ctx, shown[0], LEFT, top, w, halfH, 24);
    await photoBox(ctx, shown[1], LEFT, top + halfH + gap, w, halfH, 24);
  } else if (shown.length === 3) {
    await photoBox(ctx, shown[0], LEFT, top, w, halfH, 24);
    await photoBox(ctx, shown[1], LEFT, top + halfH + gap, half, halfH, 24);
    await photoBox(ctx, shown[2], LEFT + half + gap, top + halfH + gap, half, halfH, 24);
  } else {
    for (const [index, src] of shown.entries()) {
      await photoBox(ctx, src, LEFT + (index % 2) * (half + gap), top + Math.floor(index / 2) * (halfH + gap), half, halfH, 24);
    }
  }
  badges(ctx, input, width);
};

/** The closing slide: what to do next, with the shop's real channels only. */
const contact = async (ctx: Ctx, input: RenderInput, width: number, footerTop: number) => {
  const { listing } = input;
  badges(ctx, input, width);
  const markHeight = 120;
  let y = (footerTop - 560) / 2 + safe(input.format).top / 2;
  try {
    const mark = await loadImage(withBase("/brand/mark-white.webp"));
    ctx.drawImage(mark, LEFT, y, (mark.naturalWidth / mark.naturalHeight) * markHeight, markHeight);
  } catch {
    // The text below still says where to write.
  }
  y += markHeight + 110;
  ctx.fillStyle = FG;
  ctx.font = `800 80px ${DISPLAY}`;
  const sold = listing.status === "satildi";
  ctx.fillText(sold ? "Benzerini mi arıyorsun?" : "İlgileniyor musun?", LEFT, y);
  ctx.font = `400 36px ${TEXT}`;
  const lines = sold
    ? ["Aradığın ürünü DM ile yaz, bulunca haber verelim.", `İlanların hepsi ${site.domain} adresinde.`]
    : ["Soruların için DM at.", `İlanın ayrıntıları ve görme randevusu: ${site.domain}`, `Yalnızca ${site.serviceArea} içi.`];
  for (const line of lines) {
    y += 64;
    ctx.fillStyle = SOFT;
    ctx.fillText(fit(ctx, line, width - LEFT * 2), LEFT, y);
  }
  y += 90;
  ctx.fillStyle = LINE;
  ctx.fillRect(LEFT, y - 44, width - LEFT * 2, 2);
  ctx.font = `600 30px ${TEXT}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(fit(ctx, `${listing.title} · ${formatPrice(listing.price)}`, width - LEFT * 2), LEFT, y);
};

/** Draws one image and returns it as a PNG. */
export const renderStudio = async (input: RenderInput): Promise<Blob> => {
  await Promise.all([
    document.fonts.load(`700 60px ${DISPLAY}`),
    document.fonts.load(`800 100px ${DISPLAY}`),
    document.fonts.load(`300 30px ${DISPLAY}`),
    document.fonts.load(`400 30px ${TEXT}`),
    document.fonts.load(`600 30px ${TEXT}`),
  ]).catch(() => undefined);

  const { width, height } = FORMATS[input.format];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bu tarayıcı görsel oluşturmayı desteklemiyor.");
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);
  const footerTop = height - FOOTER - safe(input.format).bottom;

  switch (input.slide) {
    case "vitrin":
    case "kampanya":
      await showcase(ctx, input, width, height, footerTop);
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
