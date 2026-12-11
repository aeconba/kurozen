"use client";

import { CheckCircle2, AlertTriangle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "./cn";

type Toast = { id: number; message: string; tone: "ok" | "danger" };

const ToastContext = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((message: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4000);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6"
      >
        {toasts.map((toast) => {
          const Icon = toast.tone === "ok" ? CheckCircle2 : AlertTriangle;
          return (
            <div
              key={toast.id}
              role={toast.tone === "danger" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-lg bg-inverse px-4 py-3 text-sm font-medium text-inverse-fg shadow-lg",
                "animate-[toast-in_180ms_var(--ease-out-soft)]",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {toast.message}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
