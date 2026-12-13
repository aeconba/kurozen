"use client";

import { useState, type ReactNode } from "react";
import { formatDateTime } from "@/lib/labels";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";

type ChannelSwitchProps = {
  label: string;
  /** What the current state means, in one sentence. */
  description: string;
  on: boolean;
  /** The channel has its details in config.php; until then it cannot be switched on. */
  configured: boolean;
  notConfiguredHint: string;
  /** When given, switching on asks first and shows this. */
  confirmOnText?: ReactNode;
  changedBy?: string | null;
  changedAt?: string | null;
  onChange: (next: boolean) => Promise<void>;
};

/** An on/off switch for a delivery channel (SMS, customer e-mail), with an optional confirmation before it goes on. */
export const ChannelSwitch = ({
  label,
  description,
  on,
  configured,
  notConfiguredHint,
  confirmOnText,
  changedBy,
  changedAt,
  onChange,
}: ChannelSwitchProps) => {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const blocked = !on && !configured;

  const change = async (next: boolean) => {
    setBusy(true);
    try {
      await onChange(next);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-subtle">{blocked ? notConfiguredHint : description}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={label}
          disabled={busy || blocked}
          title={blocked ? notConfiguredHint : undefined}
          onClick={() => (on ? void change(false) : confirmOnText ? setConfirming(true) : void change(true))}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            on ? "bg-ok" : "bg-line-strong",
          )}
        >
          <span
            aria-hidden
            className={cn("inline-block size-5 rounded-full bg-canvas shadow transition-transform", on ? "translate-x-5.5" : "translate-x-0.5")}
          />
        </button>
      </div>
      {changedBy && changedAt && (
        <p className="mt-2 text-[11px] text-subtle">
          Son değiştiren: {changedBy} · {formatDateTime(changedAt)}
        </p>
      )}
      {confirmOnText && (
        <Dialog open={confirming} onClose={() => setConfirming(false)} title={`${label}: açılsın mı?`} size="sm">
          <div className="text-sm leading-relaxed text-muted">{confirmOnText}</div>
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Vazgeç
            </Button>
            <Button disabled={busy} onClick={() => void change(true)}>
              Aç
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
};
