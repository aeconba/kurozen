"use client";

import { BellRing, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { apiPost, errorText } from "@/lib/api";
import { partFoundChannels, sentText, type NotifySent } from "@/lib/part-found";
import { setServerNotifications, useServerMeta, type ServerNotification } from "@/lib/server-db";
import type { PartRequest } from "@/lib/types";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** Request–listing pairs that already got a "part found" notice, as "request:<id>|<listing id>" → channels. */
export const usePartFoundSent = () => {
  const meta = useServerMeta();
  return useMemo(() => partFoundChannels(meta?.notifications ?? []), [meta]);
};

/** "Part found" notice for one request–listing pair, by SMS and / or e-mail, whichever can reach the customer. */
export const NotifyButton = ({ request, listingId, sent }: { request: PartRequest; listingId: string; sent: NotifySent | undefined }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (sent) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
        <Check className="size-3.5" aria-hidden />
        {sentText(sent)}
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
          const result = await apiPost<{ sent: NotifySent; notifications: ServerNotification[] }>("admin/request-notify", {
            requestId: request.id,
            listingId,
          });
          setServerNotifications(result.notifications);
          toast(sentText(result.sent));
        } catch (error) {
          toast(errorText(error), "danger");
        } finally {
          setBusy(false);
        }
      }}
    >
      <BellRing className="size-3.5" aria-hidden />
      {busy ? "Gönderiliyor" : "Haber ver"}
    </Button>
  );
};
