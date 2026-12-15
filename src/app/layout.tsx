import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Splash } from "@/components/splash";
import { SplashController } from "@/components/splash-controller";
import { ToastProvider } from "@/components/ui/toast";
import { site } from "@/lib/site-config";
import { themeBootScript } from "@/lib/theme";
import "./globals.css";
import { withBase } from "@/lib/base-path";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Kurozen Gear · İkinci el PC sistemleri ve parçaları, Antalya",
    template: "%s · Kurozen Gear",
  },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: site.name,
    url: site.url,
    title: "Kurozen Gear · İkinci el PC sistemleri ve parçaları",
    description: site.description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Kurozen Gear logosu" }],
  },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: [{ url: withBase("/favicon.ico"), sizes: "any" }, { url: withBase("/icon-192.png"), type: "image/png", sizes: "192x192" }],
    apple: withBase("/apple-touch-icon.png"),
  },
  formatDetection: { telephone: false },
  // Google Search Console ownership (HTML tag method). Public by design: it only proves the site is ours.
  verification: { google: "C5N7pgymQRARqwElTZnl00BRk5jtQHcIM6KcIvX1PnU" },
};

// Pinch and double-tap zoom are off on phones (owner's choice); text and inputs stay at least 16 px so nothing
// needs zooming. iOS Safari ignores user-scalable, so the boot script also cancels its pinch gesture.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <noscript>
          <style>{`.kz-splash{display:none}`}</style>
        </noscript>
      </head>
      <body className="min-h-dvh bg-canvas text-fg">
        <a
          href="#icerik"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-inverse focus:px-4 focus:py-2 focus:text-inverse-fg"
        >
          İçeriğe geç
        </a>
        <Splash />
        <ToastProvider>
          <SplashController />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
