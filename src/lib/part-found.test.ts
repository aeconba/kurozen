import { describe, expect, it } from "vitest";
import { canNotifyRequest, partFoundChannels, sentText } from "./part-found";
import type { ServerNotification } from "./server-db";

const meta = { sms: false, customerMail: true, emailRecords: ["request:t1"] };

describe("canNotifyRequest", () => {
  it("offers SMS for a verified number when SMS is on", () => {
    expect(canNotifyRequest({ ...meta, sms: true, emailRecords: [] }, { id: "t2", phoneVerified: true })).toBe(true);
  });

  it("does not offer SMS for an unverified number", () => {
    expect(canNotifyRequest({ ...meta, sms: true, emailRecords: [] }, { id: "t2", phoneVerified: false })).toBe(false);
  });

  it("offers e-mail when the request has a confirmed address and customer e-mail is on", () => {
    expect(canNotifyRequest(meta, { id: "t1" })).toBe(true);
  });

  it("does not offer e-mail while customer e-mail is off", () => {
    expect(canNotifyRequest({ ...meta, customerMail: false }, { id: "t1" })).toBe(false);
  });

  it("offers nothing without server meta (demo)", () => {
    expect(canNotifyRequest(null, { id: "t1", phoneVerified: true })).toBe(false);
  });
});

describe("sentText", () => {
  it("names the channels that went out", () => {
    expect(sentText({ sms: true, mail: 0 })).toBe("SMS gönderildi");
    expect(sentText({ sms: false, mail: 2 })).toBe("E-posta gönderildi");
    expect(sentText({ sms: true, mail: 1 })).toBe("SMS ve e-posta gönderildi");
  });
});

describe("partFoundChannels", () => {
  const sent = (channel: "sms" | "mail", detail: string, status: ServerNotification["status"] = "sent"): ServerNotification => ({
    channel,
    purpose: "part-found",
    record: "request:t1",
    status,
    detail,
    at: "2026-12-13T10:00:00Z",
  });

  it("groups sent notices by request and listing", () => {
    const pairs = partFoundChannels([sent("sms", "ilan ilan_1"), sent("mail", "ilan ilan_1"), sent("mail", "ilan ilan_2")]);
    expect(pairs.get("request:t1|ilan_1")).toEqual({ sms: true, mail: 1 });
    expect(pairs.get("request:t1|ilan_2")).toEqual({ sms: false, mail: 1 });
  });

  it("ignores failed sends and other purposes", () => {
    const pairs = partFoundChannels([sent("sms", "ilan ilan_1", "failed"), { ...sent("mail", "ilan ilan_1"), purpose: "offer-price" }]);
    expect(pairs.size).toBe(0);
  });
});
