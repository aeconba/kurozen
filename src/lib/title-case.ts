/**
 * Headings, subheadings and menu items are written in title case: every word starts with a capital letter, except
 * these conjunctions (and the English "of" of game names) when they are not the first word. The rest of each word is left as written (PC, RTX, iPhone).
 */
const SMALL_WORDS = new Set(["ve", "ile", "veya", "ya", "da", "de", "ki", "için", "of"]);
/** The question particle and its personal / tense endings (mı, misin, muyuz, mıydı…) are written apart and stay small. */
const QUESTION_PARTICLE = /^m[ıiuü](s[ıiuü]n|s[ıiuü]n[ıiuü]z|y[ıiuü]m|y[ıiuü]z|yd[ıiuü]|ym[ıiuü]ş)?$/u;

const LETTER = /\p{L}/u;
const LOWER = /\p{Ll}/u;
const UPPER = /\p{Lu}/u;
const DIGIT = /\d/;

const capitaliseSegment = (segment: string, first: boolean): string => {
  const start = segment.search(LETTER);
  if (start < 0) return segment;
  const head = segment.charAt(start);
  if (!LOWER.test(head)) return segment;
  const rest = segment.slice(start + 1);
  // A word that already has a capital inside (iPhone, eSIM) is a name, one with a digit a code (v0.21, m.2): keep it.
  if (UPPER.test(rest) || DIGIT.test(segment)) return segment;
  const bare = segment.slice(start).replace(/[^\p{L}]+$/u, "").toLocaleLowerCase("tr");
  if (!first && (SMALL_WORDS.has(bare) || QUESTION_PARTICLE.test(bare))) return segment;
  return segment.slice(0, start) + head.toLocaleUpperCase("tr") + rest;
};

export const titleCase = (text: string): string => {
  let seenWord = false;
  return text
    .split(/(\s+)/)
    .map((token) => {
      if (!LETTER.test(token)) return token;
      const first = !seenWord;
      seenWord = true;
      return token
        .split("-")
        .map((segment, index) => capitaliseSegment(segment, first && index === 0))
        .join("-");
    })
    .join("");
};

export const isTitleCase = (text: string): boolean => titleCase(text) === text;
