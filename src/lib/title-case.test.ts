import { describe, expect, it } from "vitest";
import { isTitleCase, titleCase } from "./title-case";

describe("titleCase", () => {
  it("capitalises every word", () => {
    expect(titleCase("Sistemini sat")).toBe("Sistemini Sat");
    expect(titleCase("nasıl çalışıyoruz")).toBe("Nasıl Çalışıyoruz");
  });

  it("keeps Turkish conjunctions small, except at the start", () => {
    expect(titleCase("İkinci el PC sistemleri ve parçaları")).toBe("İkinci El PC Sistemleri ve Parçaları");
    expect(titleCase("ve sonra")).toBe("Ve Sonra");
    expect(titleCase("Kargo ya da elden teslim için")).toBe("Kargo ya da Elden Teslim için");
  });

  it("keeps the English 'of' in game names small", () => {
    expect(titleCase("League of Legends")).toBe("League of Legends");
  });

  it("keeps the question particle small", () => {
    expect(titleCase("Aradığını bulamadın mı?")).toBe("Aradığını Bulamadın mı?");
    expect(titleCase("Hazır mısın?")).toBe("Hazır mısın?");
    expect(titleCase("Takas var mı")).toBe("Takas Var mı");
  });

  it("uses the Turkish dotted capital I", () => {
    expect(titleCase("ikinci el ilanlar")).toBe("İkinci El İlanlar");
  });

  it("handles hyphens, apostrophes and numbers", () => {
    expect(titleCase("e-posta adresin")).toBe("E-Posta Adresin");
    expect(titleCase("Antalya'da ikinci el")).toBe("Antalya'da İkinci El");
    expect(titleCase("1 ay garanti")).toBe("1 Ay Garanti");
    expect(titleCase("Sık sorulan sorular (SSS)")).toBe("Sık Sorulan Sorular (SSS)");
  });

  it("leaves words with digits alone (versions, model codes)", () => {
    expect(titleCase("Sürüm v0.21.0")).toBe("Sürüm v0.21.0");
    expect(titleCase("2 adet m.2 yuvası")).toBe("2 Adet m.2 Yuvası");
  });

  it("leaves words with inner capitals alone", () => {
    expect(titleCase("iPhone ile takas")).toBe("iPhone ile Takas");
    expect(titleCase("RTX kartlar")).toBe("RTX Kartlar");
  });

  it("keeps punctuation and spacing", () => {
    expect(titleCase("Teşekkürler, ürünün hayırlı olsun")).toBe("Teşekkürler, Ürünün Hayırlı Olsun");
    expect(titleCase("Kurozen Gear · ikinci el")).toBe("Kurozen Gear · İkinci El");
  });
});

describe("isTitleCase", () => {
  it("accepts title-cased text and rejects sentence case", () => {
    expect(isTitleCase("Sistemini Sat")).toBe(true);
    expect(isTitleCase("Sistemini sat")).toBe(false);
    expect(isTitleCase("PC ve Parça")).toBe(true);
  });
});
