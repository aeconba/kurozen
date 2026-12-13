import type { ServerMeta, ServerNotification } from "./server-db";

/** What one "part found" notice reached: SMS or not, and how many e-mails. */
export type NotifySent = { sms: boolean; mail: number };

type ReachMeta = Pick<ServerMeta, "sms" | "customerMail" | "emailRecords">;

/** A request can hear "part found" by SMS (verified number, SMS on) or e-mail (confirmed address, customer e-mail on). */
export const canNotifyRequest = (meta: ReachMeta | null | undefined, request: { id: string; phoneVerified?: boolean }) =>
  Boolean(meta && ((meta.sms && request.phoneVerified) || (meta.customerMail && meta.emailRecords?.includes(`request:${request.id}`))));

export const sentText = (sent: NotifySent) =>
  sent.sms && sent.mail > 0 ? "SMS ve e-posta gönderildi" : sent.sms ? "SMS gönderildi" : "E-posta gönderildi";

/** Sent "part found" notices per request–listing pair ("request:<id>|<listing id>"). */
export const partFoundChannels = (notifications: ServerNotification[]) => {
  const pairs = new Map<string, NotifySent>();
  for (const item of notifications) {
    if (item.purpose !== "part-found" || item.status !== "sent") continue;
    const key = `${item.record}|${item.detail.replace(/^ilan /, "")}`;
    const current = pairs.get(key) ?? { sms: false, mail: 0 };
    pairs.set(key, item.channel === "sms" ? { ...current, sms: true } : { ...current, mail: current.mail + 1 });
  }
  return pairs;
};
