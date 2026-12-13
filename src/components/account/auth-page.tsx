import { Suspense, type ReactNode } from "react";
import { Mark } from "@/components/brand";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { site } from "@/lib/site-config";
import { LoginPoints } from "./login-points";

/** The frame of /giris/ and /kayit/: dark side panel with the mark and slogan, the form on the right. */
export const AuthPage = ({ eyebrow, title, mode, children }: { eyebrow: string; title: string; mode: "login" | "register"; children: ReactNode }) => (
  <Container className="py-8 sm:py-14 lg:py-20">
    <div className="grid overflow-hidden rounded-2xl border border-line lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="dark flex flex-col justify-between gap-10 bg-canvas p-6 text-fg sm:p-10 lg:p-12">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
          <LoginPoints mode={mode} />
        </div>
        <div className="flex items-center gap-5 lg:w-fit lg:flex-col lg:gap-5">
          <Mark tone="white" className="w-16 sm:w-20 lg:w-28" />
          <p className="font-display text-lg font-normal sm:text-xl">{site.slogan}</p>
        </div>
      </aside>
      <div className="p-6 sm:p-10 lg:p-12">
        <Suspense fallback={<LoadingBlock rows={2} />}>{children}</Suspense>
      </div>
    </div>
  </Container>
);
