"use client";

import { renderStudio, studioFileName } from "./instagram-render";
import type { Listing } from "./types";

/** Instagram portrait post size. */
export const SHARE_IMAGE = { width: 1080, height: 1350 } as const;

/**
 * The visitor's share image: the Instagram Stüdyosu's Vitrin post (1080×1350) with the cover photo.
 * `photoSrc` is the cover photo as the page already shows it (sample file or object URL).
 */
export const renderShareImage = (listing: Listing, photoSrc: string | null): Promise<Blob> =>
  renderStudio({ listing, format: "gonderi", slide: "vitrin", photos: photoSrc ? [photoSrc] : [], now: new Date() });

/** File name like kurozen-rtx-3070-8-gb.png */
export const shareImageName = (listing: Listing) => studioFileName(listing);
