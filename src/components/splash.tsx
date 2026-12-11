import { withBase } from "@/lib/base-path";

/* eslint-disable @next/next/no-img-element -- static export, pre-sized WebP marks */

/**
 * Wordless mark on the page background, gently pulsing while the page loads.
 * Rendered on the server with data-state="boot"; SplashController hides it after hydration.
 * If JavaScript never runs, a CSS fallback hides it after a few seconds and <noscript> hides it at once.
 */
export const Splash = () => (
  <div id="kz-splash" className="kz-splash" data-state="boot" role="status" aria-live="polite" aria-busy="true">
    <div className="kz-splash__mark">
      <img src={withBase("/brand/mark-black.webp")} alt="" width={640} height={515} fetchPriority="high" className="dark:hidden" />
      <img src={withBase("/brand/mark-white.webp")} alt="" width={640} height={515} className="hidden dark:block" />
    </div>
    <span className="sr-only" data-splash-label>
      Sayfa yükleniyor
    </span>
  </div>
);
