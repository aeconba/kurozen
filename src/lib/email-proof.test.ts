import { beforeEach, describe, expect, it } from "vitest";
import { clearEmailProof, emailChoiceError, emailPayload, emailStatusText, readEmailProof, saveEmailProof } from "./email-proof";

const PROOF = "p".repeat(64);

beforeEach(() => localStorage.clear());

describe("email proof", () => {
  it("keeps the confirmed address and its proof in this browser", () => {
    saveEmailProof("ayse@ornek.com", PROOF);
    expect(readEmailProof()).toEqual({ email: "ayse@ornek.com", proof: PROOF });
  });

  it("reads broken or foreign data as no proof", () => {
    localStorage.setItem("kurozen:email", "{bozuk");
    expect(readEmailProof()).toBeNull();
    localStorage.setItem("kurozen:email", JSON.stringify({ email: 3, proof: PROOF }));
    expect(readEmailProof()).toBeNull();
  });

  it("forgets the proof", () => {
    saveEmailProof("ayse@ornek.com", PROOF);
    clearEmailProof();
    expect(readEmailProof()).toBeNull();
  });
});

describe("emailPayload", () => {
  it("sends nothing when the box is not ticked or the address is empty", () => {
    expect(emailPayload({ wanted: false, email: "ayse@ornek.com" })).toEqual({});
    expect(emailPayload({ wanted: true, email: "   " })).toEqual({});
  });

  it("sends the address, and the proof only when it is for the same address", () => {
    saveEmailProof("ayse@ornek.com", PROOF);
    expect(emailPayload({ wanted: true, email: " Ayse@Ornek.com " })).toEqual({ email: "ayse@ornek.com", emailProof: PROOF });
    expect(emailPayload({ wanted: true, email: "baska@ornek.com" })).toEqual({ email: "baska@ornek.com" });
  });
});

describe("emailStatusText", () => {
  it("tells what happens next for a pending or confirmed address", () => {
    expect(emailStatusText("pending", "a@b.co")).toMatch(/doğrulama bağlantısı/);
    expect(emailStatusText("confirmed", "a@b.co")).toBe("Bildirimler a@b.co adresine de gelecek.");
  });

  it("says nothing when no address was sent or e-mail is off", () => {
    expect(emailStatusText("off", "a@b.co")).toBeNull();
    expect(emailStatusText("none", "a@b.co")).toBeNull();
  });
});

describe("emailChoiceError", () => {
  it("checks the address only when the box is ticked", () => {
    expect(emailChoiceError({ wanted: false, email: "bozuk" })).toBeUndefined();
    expect(emailChoiceError({ wanted: true, email: " Ayse@Ornek.com " })).toBeUndefined();
    expect(emailChoiceError({ wanted: true, email: "" })).toMatch(/E-posta adresini yaz/);
    expect(emailChoiceError({ wanted: true, email: "ayse@ornek" })).toMatch(/Geçerli bir e-posta/);
    expect(emailChoiceError({ wanted: true, email: "ay se@ornek.com" })).toMatch(/Geçerli bir e-posta/);
  });
});
