import { beforeEach, describe, expect, it } from "vitest";
import { alertKeyFor, clearAlertKeys, forgetAlert, readAlertKeys, rememberAlert } from "./my-alerts";

describe("price alert keys", () => {
  beforeEach(() => localStorage.clear());

  it("keeps each alert's key by listing until it is forgotten", () => {
    rememberAlert("alarm_1", "ilan_a", "k1");
    rememberAlert("alarm_2", "ilan_b", "k2");
    expect(readAlertKeys()).toEqual({ alarm_1: { listingId: "ilan_a", key: "k1" }, alarm_2: { listingId: "ilan_b", key: "k2" } });
    expect(alertKeyFor("ilan_b")).toEqual({ id: "alarm_2", key: "k2" });
    forgetAlert("alarm_1");
    expect(Object.keys(readAlertKeys())).toEqual(["alarm_2"]);
    clearAlertKeys();
    expect(readAlertKeys()).toEqual({});
  });

  it("treats broken or foreign storage as empty", () => {
    localStorage.setItem("kurozen:alarmlar", "{bozuk");
    expect(readAlertKeys()).toEqual({});
    localStorage.setItem("kurozen:alarmlar", JSON.stringify({ a: { listingId: 3, key: "x" }, b: "y", c: { listingId: "i", key: "k" } }));
    expect(readAlertKeys()).toEqual({ c: { listingId: "i", key: "k" } });
    expect(alertKeyFor("yok")).toBeNull();
  });
});
