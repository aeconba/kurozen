/**
 * Set NEXT_PUBLIC_BASE_PATH (e.g. "/kurozen") when the site is served from a sub-folder,
 * such as the GitHub Pages preview. Empty for kurozen.tr.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefixes a root-relative file path (images, icons) with the base path. Next's Link and router do this themselves. */
export const withBase = (path: string) => (path.startsWith("/") ? `${BASE_PATH}${path}` : path);
