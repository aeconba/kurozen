import type { Metadata } from "next";
import { site } from "./site-config";
import { titleCase } from "./title-case";

type PageMetaInput = { title: string; description: string; path: string; noindex?: boolean };

/** Per-page title, description, canonical URL and social preview. */
export const pageMeta = ({ title: rawTitle, description, path, noindex }: PageMetaInput): Metadata => {
  const title = titleCase(rawTitle);
  return {
  title,
  description,
  alternates: { canonical: path },
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: site.name,
    url: path,
    title: `${title} · ${site.name}`,
    description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Kurozen Gear logosu" }],
  },
  robots: noindex ? { index: false, follow: false } : undefined,
  };
};
