"use client";

import { Check, MessageSquareText } from "lucide-react";
import { useMemo, useState } from "react";
import { apiPost, errorText } from "@/lib/api";
import { setServerNotifications, useServerMeta, type ServerNotification } from "@/lib/server-db";
import type { PartRequest } from "@/lib/types";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** Request–listing pairs that already got a "part found" SMS, as "request:<id>|<listing id>". */
export const usePartFoundSent = () => {
  const meta = useServerMeta();
  return useMemo(
    () =>
      new Set(
        (meta?.notifications ?? [])
          .filter((item) => item.purpose === "part-found" && item.status === "sent")
          .map((item) => `${item.record}|${item.detail.replace(/^ilan /, "")}`),
      ),
    [meta],
  );
};

/** "Part found" SMS for one request–listing pair; shown only with SMS set up and a verified number. */
export const NotifyButton = ({ request, listingId, sent }: { request: PartRequest; listingId: string; sent: boolean }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (sent) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
        <Check className="size-3.5" aria-hidden />
        SMS gönderildi
      </span>
    );
  }
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await apiPost<{ notifications: ServerNotification[] }>("admin/request-notify", {
            requestId: request.id,
            listingId,
          });
          setServerNotifications(result.notifications);
          toast("SMS gönderildi");
        } catch (error) {
          toast(errorText(error), "danger");
        } finally {
          setBusy(false);
        }
      }}
    >
      <MessageSquareText className="size-3.5" aria-hidden />
      {busy ? "Gönderiliyor" : "SMS ile haber ver"}
    </Button>
  );
};

