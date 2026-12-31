import { describe, expect, it } from "vitest";
import { nextReaction, parseInline, parseMarkdown, plainText, readMinutes, slugify } from "./blog";

describe("slugify", () => {
  it("turns a Turkish title into a URL slug", () => {
    expect(slugify("İkinci El Ekran Kartı Alırken Nelere Dikkat Edilmeli?")).toBe("ikinci-el-ekran-karti-alirken-nelere-dikkat-edilmeli");
    expect(slugify("  Şu   ÇÖĞÜ — test!! ")).toBe("su-cogu-test");
  });

  it("caps the length at 80 without a trailing dash", () => {
    const slug = slugify("kelime ".repeat(30));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("parseMarkdown", () => {
  it("reads headings, paragraphs, lists, quotes and rules", () => {
    const blocks = parseMarkdown("## Başlık\n\nBir paragraf\nikinci satır.\n\n- bir\n- iki\n\n1. ilk\n2. ikinci\n\n> alıntı\n\n---\n\n### Alt");
    expect(blocks.map((block) => block.type)).toEqual(["h2", "p", "ul", "ol", "quote", "hr", "h3"]);
    expect(blocks[1]).toMatchObject({ type: "p", text: "Bir paragraf ikinci satır." });
    expect(blocks[2]).toMatchObject({ type: "ul", items: ["bir", "iki"] });
    expect(blocks[3]).toMatchObject({ type: "ol", items: ["ilk", "ikinci"] });
  });

  it("accepts only uploaded photos as images", () => {
    expect(parseMarkdown("![Kart](photo:p_abc123)")).toEqual([{ type: "img", photoId: "p_abc123", alt: "Kart" }]);
    expect(parseMarkdown("![x](https://evil.example/a.png)")).toEqual([{ type: "p", text: "![x](https://evil.example/a.png)" }]);
  });
});

describe("parseInline", () => {
  it("reads bold, italic and links", () => {
    expect(parseInline("a **kalın** ve *eğik* [ilan](/ilanlar/)")).toEqual([
      { type: "text", text: "a " },
      { type: "b", text: "kalın" },
      { type: "text", text: " ve " },
      { type: "i", text: "eğik" },
      { type: "text", text: " " },
      { type: "a", text: "ilan", href: "/ilanlar/" },
    ]);
  });

  it("keeps unsafe links as plain text", () => {
    expect(parseInline("[tıkla](javascript:alert(1))")).toEqual([{ type: "text", text: "[tıkla](javascript:alert(1))" }]);
    expect(parseInline("[site](https://kurozen.tr/)")).toEqual([{ type: "a", text: "site", href: "https://kurozen.tr/" }]);
  });
});

describe("plainText and readMinutes", () => {
  it("strips the markup", () => {
    expect(plainText("## Başlık\n\nBu **kalın** bir [bağlantı](/x/).\n\n![a](photo:p1)")).toBe("Başlık Bu kalın bir bağlantı.");
  });

  it("counts at least one minute, about 200 words a minute", () => {
    expect(readMinutes("kısa")).toBe(1);
    expect(readMinutes("kelime ".repeat(450))).toBe(3);
  });
});

describe("nextReaction", () => {
  it("sets a reaction when there is none", () => {
    expect(nextReaction(null, "like")).toBe("like");
    expect(nextReaction(null, "dislike")).toBe("dislike");
  });

  it("takes the reaction back when the same button is pressed again", () => {
    expect(nextReaction("like", "like")).toBe("none");
    expect(nextReaction("dislike", "dislike")).toBe("none");
  });

  it("switches between like and dislike", () => {
    expect(nextReaction("like", "dislike")).toBe("dislike");
    expect(nextReaction("dislike", "like")).toBe("like");
  });
});
