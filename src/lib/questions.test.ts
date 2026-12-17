import { describe, expect, it } from "vitest";
import { QUESTION_MAX, questionError, sortQuestions, type PublicQuestion } from "./questions";

describe("questionError", () => {
  it("accepts a plain question about the item", () => {
    expect(questionError("Kartın garantisi devam ediyor mu, kutusu var mı?")).toBeNull();
  });

  it("asks for a real question: at least 10 characters, at most the limit", () => {
    expect(questionError("  var mı ")).toMatch(/en az 10/);
    expect(questionError("a".repeat(QUESTION_MAX + 1))).toMatch(new RegExp(`en fazla ${QUESTION_MAX}`));
  });

  it("refuses links, e-mail addresses and phone numbers: everything public stays about the item", () => {
    for (const text of [
      "Şuradaki ilana bakar mısın https://ornek.com/ilan",
      "Detaylar için www.ornek.com adresine bakın lütfen",
      "Bana yazın lütfen ornek@ornek.com adresinden",
      "Beni arayın 0532 123 45 67 numaradan ulaşırsınız",
      "Beni arayın +90 532 123 4567 ulaşırsınız",
    ]) {
      expect(questionError(text), text).not.toBeNull();
    }
  });

  it("keeps model numbers and prices, which look like digits but are not phone numbers", () => {
    expect(questionError("RTX 3060 12GB ile 4K oynanır mı, 15.000 TL olur mu?")).toBeNull();
    expect(questionError("i5-12400F ile B660 anakart uyumlu mu acaba?")).toBeNull();
  });
});

describe("sortQuestions", () => {
  it("shows the shop's own common questions first, then the newest answers", () => {
    const list: PublicQuestion[] = [
      { id: "a", text: "Eski soru?", answer: "Evet.", answeredAt: "2026-01-01T00:00:00Z", faq: false },
      { id: "b", text: "Sık soru?", answer: "Hayır.", answeredAt: "2025-01-01T00:00:00Z", faq: true },
      { id: "c", text: "Yeni soru?", answer: "Olur.", answeredAt: "2026-02-01T00:00:00Z", faq: false },
    ];
    expect(sortQuestions(list).map((item) => item.id)).toEqual(["b", "c", "a"]);
  });
});
