/**
 * Listing questions: a signed-in member asks about a listing, the shop answers, and only answered questions are shown,
 * without the asker's name. The same rules run on the server (server/api/lib/questions.php).
 */

export const QUESTION_MIN = 10;
export const QUESTION_MAX = 500;
export const ANSWER_MAX = 1000;

/** What the listing page shows: the question and the shop's answer, never who asked. */
export type PublicQuestion = { id: string; text: string; answer: string; answeredAt: string; faq: boolean };

/** The member's own question, answered or not. */
export type MyQuestion = {
  id: string;
  listingId: string;
  listingTitle: string;
  text: string;
  answer: string;
  answeredAt: string | null;
  createdAt: string;
  /** Hidden by the shop: kept for the member, not shown on the listing. */
  hidden: boolean;
};

/** As the panel sees it: the first name of the asker, never their e-mail or number. */
export type AdminQuestion = MyQuestion & { name: string; faq: boolean };

const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|tr|io|me|ly|gl|co|info|biz|xyz|link)\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
/** Ten or more digits in a row, spaces, dots, dashes and brackets between them allowed: a phone number. */
const PHONE = /(?:\+?\d[\s().-]*){10,}/;

/** Why a question cannot be sent, or null. Links and contact details stay out: everything shown is about the item. */
export const questionError = (text: string): string | null => {
  const value = text.trim();
  if (value.length < QUESTION_MIN) return `Sorun en az ${QUESTION_MIN} karakter olmalı.`;
  if (value.length > QUESTION_MAX) return `Sorun en fazla ${QUESTION_MAX} karakter olabilir.`;
  if (LINK.test(value)) return "Soruya bağlantı ekleyemezsin.";
  if (EMAIL.test(value) || PHONE.test(value)) return "Soruya e-posta adresi ya da telefon numarası yazma; yanıtı sana e-postayla haber veririz.";
  return null;
};

/** The shop's own common questions first, then the newest answers. */
export const sortQuestions = <T extends { faq: boolean; answeredAt: string | null }>(list: T[]): T[] =>
  [...list].sort((a, b) => Number(b.faq) - Number(a.faq) || (b.answeredAt ?? "").localeCompare(a.answeredAt ?? ""));
