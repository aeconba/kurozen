#!/usr/bin/env node
/**
 * Lists the headings (h1-h3) and page titles in the built site (out/) that are not in title case, the house style
 * for headings: every word starts with a capital, except ve, ile, veya, ya, da, de, ki, için.
 * Usage: node scripts/heading-audit.mjs [outDir]   Exit code 1 when anything is listed.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SMALL = new Set(["ve", "ile", "veya", "ya", "da", "de", "ki", "için"]);
const LETTER = /\p{L}/u;
const LOWER = /\p{Ll}/u;
const UPPER = /\p{Lu}/u;

// Same rule as src/lib/title-case.ts (kept in plain JS so the script runs without a build step).
const ok = (text) => {
  let first = true;
  for (const token of text.split(/\s+/)) {
    if (!LETTER.test(token)) continue;
    for (const [index, segment] of token.split("-").entries()) {
      const start = segment.search(LETTER);
      if (start < 0) continue;
      const head = segment[start];
      const rest = segment.slice(start + 1);
      const bare = segment.slice(start).replace(/[^\p{L}]+$/u, "").toLocaleLowerCase("tr");
      const isFirst = first && index === 0;
      if (LOWER.test(head) && !UPPER.test(rest) && !/\d/.test(segment) && (isFirst || !SMALL.has(bare))) return false;
    }
    first = false;
  }
  return true;
};

const decode = (text) =>
  text
    .replace(/<!--.*?-->/gs, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&rsquo;|&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const outDir = process.argv[2] ?? "out";
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith(".html")) files.push(path);
  }
};
walk(outDir);

const problems = new Map();
for (const file of files) {
  const html = readFileSync(file, "utf8");
  const page = "/" + relative(outDir, file).replace(/index\.html$/, "").replace(/\.html$/, "");
  const found = [];
  for (const match of html.matchAll(/<(h[1-3])\b[^>]*>(.*?)<\/\1>/gs)) {
    const text = decode(match[2]);
    if (text && !ok(text)) found.push(`${match[1]}: ${text}`);
  }
  const title = html.match(/<title>(.*?)<\/title>/s);
  if (title) {
    const text = decode(title[1]);
    if (!ok(text)) found.push(`title: ${text}`);
  }
  for (const line of found) problems.set(line, [...(problems.get(line) ?? []), page]);
}

for (const [line, pages] of problems) console.log(`${line}   [${pages.slice(0, 3).join(", ")}${pages.length > 3 ? ` +${pages.length - 3}` : ""}]`);
console.log(`\n${problems.size} heading(s) not in title case across ${files.length} pages`);
process.exit(problems.size ? 1 : 0);
