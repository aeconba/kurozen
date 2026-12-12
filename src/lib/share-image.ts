"use client";

import { withBase } from "./base-path";
import { categoryLabel, conditionLabel, formatPrice } from "./labels";
import { site } from "./site-config";
import type { Listing } from "./types";

/** Instagram portrait post size. */
export const SHARE_IMAGE = { width: 1080, height: 1350 } as const;

const DISPLAY = '"Montserrat Variable", Montserrat, system-ui, sans-serif';
const TEXT = '"Inter Variable", Inter, system-ui, sans-serif';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Görsel yüklenemedi: ${src}`));
    image.src = src;
  });

const drawCover = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) => {
  const iw = image.naturalWidth || w;
  const ih = image.naturalHeight || h;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
};

/** Breaks text into at most `maxLines` lines that fit `width`; the last line ends with … when cut. */
const wrap = (ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) => {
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

const pill = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, dark: boolean) => {
  ctx.font = `700 26px ${DISPLAY}`;
  const w = ctx.measureText(text).width + 44;
  ctx.fillStyle = dark ? "#0a0a0a" : "#ffffff";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 52, 26);
  ctx.fill();
  ctx.fillStyle = dark ? "#ffffff" : "#0a0a0a";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 22, y + 27);
  ctx.textBaseline = "alphabetic";
  return w;
};

/**
 * Draws a 1080×1350 post for a listing: photo, title, price, three key specs and the logo.
 * `photoSrc` is the cover photo as the page already shows it (sample file or object URL).
 */
export const renderShareImage = async (listing: Listing, photoSrc: string | null): Promise<Blob> => {
  await Promise.all([
    document.fonts.load(`700 60px ${DISPLAY}`),
    document.fonts.load(`800 100px ${DISPLAY}`),
    document.fonts.load(`400 30px ${TEXT}`),
  ]).catch(() => undefined);

  const { width, height } = SHARE_IMAGE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bu tarayıcı görsel oluşturmayı desteklemiyor.");

  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, width, height);

  // Photo, fading into the background.
  const photoHeight = 700;
  if (photoSrc) {
    const photo = await loadImage(photoSrc);
    drawCover(ctx, photo, 0, 0, width, photoHeight);
  }
  const fade = ctx.createLinearGradient(0, photoHeight - 260, 0, photoHeight);
  fade.addColorStop(0, "rgba(10,10,10,0)");
  fade.addColorStop(1, "rgba(10,10,10,1)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, photoHeight - 260, width, 260);

  // Badges.
  let badgeX = 56;
  if (listing.isSample) badgeX += pill(ctx, "ÖRNEK İLAN", badgeX, 56, false) + 14;
  if (listing.status === "satildi") pill(ctx, "SATILDI", badgeX, 56, true);
  if (listing.status === "rezerve") pill(ctx, "REZERVE", badgeX, 56, false);

  const left = 72;
  const textWidth = width - left * 2;
  let y = photoHeight + 20;

  ctx.fillStyle = "#a3a3a3";
  ctx.font = `600 26px ${DISPLAY}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
  ctx.fillText(`${categoryLabel[listing.category]} · ${conditionLabel[listing.condition]}`.toLocaleUpperCase("tr"), left, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 58px ${DISPLAY}`;
  y += 78;
  for (const line of wrap(ctx, listing.title, textWidth, 2)) {
    ctx.fillText(line, left, y);
    y += 70;
  }

  ctx.font = `800 104px ${DISPLAY}`;
  y += 70;
  ctx.fillText(formatPrice(listing.price), left, y);

  const specs = listing.specs.slice(0, 3);
  y += 30;
  ctx.font = `400 30px ${TEXT}`;
  for (const spec of specs) {
    y += 46;
    ctx.fillStyle = "#8a8a8a";
    ctx.fillText(spec.label, left, y);
    ctx.fillStyle = "#e5e5e5";
    const value = wrap(ctx, spec.value, textWidth - 300, 1)[0] ?? "";
    ctx.fillText(value, left + 300, y);
  }

  // Footer: logo and where to find the shop.
  const footerTop = height - 132;
  ctx.fillStyle = "#262626";
  ctx.fillRect(left, footerTop, textWidth, 2);
  // Same lockup as the site: eagle mark, then "KUROZEN" heavy and "GEAR" light with wide tracking.
  const logoHeight = 50;
  let textLeft = left;
  try {
    const mark = await loadImage(withBase("/brand/mark-white.webp"));
    const markWidth = (mark.naturalWidth / mark.naturalHeight) * logoHeight;
    ctx.drawImage(mark, left, footerTop + 40, markWidth, logoHeight);
    textLeft = left + markWidth + 18;
  } catch {
    // Without the mark the name alone still identifies the shop.
  }
  const baseline = footerTop + 77;
  ctx.fillStyle = "#ffffff";
  ctx.letterSpacing = "6px";
  ctx.font = `800 30px ${DISPLAY}`;
  ctx.fillText("KUROZEN", textLeft, baseline);
  const kurozenWidth = ctx.measureText("KUROZEN").width;
  ctx.font = `300 30px ${DISPLAY}`;
  ctx.fillText("GEAR", textLeft + kurozenWidth + 14, baseline);
  ctx.letterSpacing = "0px";
  ctx.font = `500 28px ${TEXT}`;
  ctx.fillStyle = "#d4d4d4";
  ctx.textAlign = "right";
  ctx.fillText(`${site.domain} · @${site.instagram.handle}`, width - left, footerTop + 62);
  ctx.fillStyle = "#8a8a8a";
  ctx.fillText(`Yalnızca ${site.serviceArea} içi`, width - left, footerTop + 100);
  ctx.textAlign = "left";

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Görsel oluşturulamadı."))), "image/png"),
  );
};

/** File name like kurozen-rtx-3070-8-gb.png */
export const shareImageName = (listing: Listing) =>
  `kurozen-${listing.title
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)}.png`;
