"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { finishBootSplash, onRouteRendered } from "@/lib/splash";

/** Hides the boot splash once the app has hydrated and ends sign-in / sign-out transitions after navigation. */
export const SplashController = () => {
  const pathname = usePathname();

  useEffect(() => {
    void finishBootSplash();
  }, []);

  useEffect(() => {
    onRouteRendered();
  }, [pathname]);

  return null;
};
