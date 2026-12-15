import { site } from "@/lib/site-config";

/**
 * Structured data in the built HTML (not added after load), so search engines read it without running scripts.
 * JSON.stringify output is made safe for a <script> element by escaping "<".
 */
export const JsonLd = ({ data }: { data: Record<string, unknown> }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
);

export const breadcrumbLd = (items: Array<{ name: string; path: string }>) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Ana sayfa", path: "/" }, ...items].map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: `${site.url}${item.path}`,
  })),
});

/**
 * Who Kurozen Gear is, for the brand search ("Kurozen Gear"): name, logo, Instagram and the area served. Only facts
 * from site-config; no address or phone until the business gives them.
 */
export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${site.url}/#kurozen`,
      name: site.name,
      alternateName: ["Kurozen", "Kurozen Gear Antalya"],
      ...(site.business.legalName ? { legalName: site.business.legalName } : {}),
      url: `${site.url}/`,
      logo: `${site.url}/icon-512.png`,
      description: site.description,
      areaServed: { "@type": "City", name: site.serviceArea },
      sameAs: [site.instagram.url],
      ...(site.business.address ? { address: site.business.address } : {}),
      ...(site.business.phone ? { telephone: site.business.phone } : {}),
      ...(site.business.email ? { email: site.business.email } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${site.url}/#site`,
      name: site.name,
      alternateName: "Kurozen",
      url: `${site.url}/`,
      inLanguage: "tr-TR",
      publisher: { "@id": `${site.url}/#kurozen` },
    },
  ],
});
