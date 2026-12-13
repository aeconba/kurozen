import type { MetadataRoute } from "next";
import { site } from "@/lib/site-config";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/yonetim/", "/hesabim/", "/giris/", "/kayit/", "/teklif-olustur/"] },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
