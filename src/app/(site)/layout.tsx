import type { ReactNode } from "react";
import { DemoBar, StorageNotice } from "@/components/demo-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <DemoBar />
      <SiteHeader />
      <main id="icerik" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter />
      <StorageNotice />
    </>
  );
}
