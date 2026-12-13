import { describe, expect, it } from "vitest";
import { isGoogleReviewUrl, whatsappLink } from "./contact-links";

describe("whatsappLink", () => {
  it("builds a wa.me link with the encoded text", () => {
    expect(whatsappLink("905321234567", "Merhaba")).toBe("https://wa.me/905321234567?text=Merhaba");
    expect(whatsappLink("905321234567", "Fiyat: 12.000 ₺?")).toBe(`https://wa.me/905321234567?text=${encodeURIComponent("Fiyat: 12.000 ₺?")}`);
  });

  it("refuses numbers that are not 905xxxxxxxxx", () => {
    expect(whatsappLink("05321234567", "x")).toBeNull();
    expect(whatsappLink("+905321234567", "x")).toBeNull();
    expect(whatsappLink("9053212345678", "x")).toBeNull();
    expect(whatsappLink(null, "x")).toBeNull();
  });
});

describe("isGoogleReviewUrl", () => {
  it("accepts Google review hosts over https", () => {
    expect(isGoogleReviewUrl("https://g.page/r/abc/review")).toBe(true);
    expect(isGoogleReviewUrl("https://maps.app.goo.gl/xyz")).toBe(true);
    expect(isGoogleReviewUrl("https://www.google.com/maps/place/x")).toBe(true);
    expect(isGoogleReviewUrl("https://search.google.com/local/writereview?placeid=abc")).toBe(true);
  });

  it("refuses other schemes, look-alike hosts and odd URLs", () => {
    expect(isGoogleReviewUrl("http://g.page/r/abc")).toBe(false);
    expect(isGoogleReviewUrl("https://g.page.evil.com/r")).toBe(false);
    expect(isGoogleReviewUrl("https://evil.example/g.page")).toBe(false);
    expect(isGoogleReviewUrl("https://user:pass@g.page/r")).toBe(false);
    expect(isGoogleReviewUrl("https://g.page:8443/r")).toBe(false);
    expect(isGoogleReviewUrl("javascript:alert(1)//https://g.page")).toBe(false);
    expect(isGoogleReviewUrl(`https://g.page/${"a".repeat(300)}`)).toBe(false);
    expect(isGoogleReviewUrl("")).toBe(false);
  });
});
