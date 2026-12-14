import type { MetadataRoute } from "next";
import { legalDocs } from "@/content/legal-index";
import { site } from "@/lib/site-config";

export const dynamic = "force-static";

const pages = ["/", "/ilanlar/", "/sistemini-sat/", "/parca-talebi/", "/sistem-topla/", "/hakkimizda/", "/garanti/", "/iletisim/", "/demo-hakkinda/", "/yasal/"];

export default function sitemap(): MetadataRoute.Sitemap {
  return [...pages, ...legalDocs.map((doc) => `/yasal/${doc.slug}/`)].map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "/ilanlar/" ? "daily" : "monthly",
    priority: path === "/" ? 1 : path.startsWith("/yasal") ? 0.3 : 0.7,
  }));
}
