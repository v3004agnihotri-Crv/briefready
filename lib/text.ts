/**
 * Text helpers shared by the server and the browser.
 * The quote finder is the heart of the trust layer: a point can only be
 * Confirmed if its quote is really in the request.
 */

const CHAR_MAP: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  " ": " ",
};

function normChar(c: string): string {
  return (CHAR_MAP[c] ?? c).toLowerCase();
}

/**
 * Lowercases, unifies quotes and dashes, and collapses whitespace.
 * Returns the normalised string and, for each of its characters,
 * the index of the matching character in the original text.
 */
export function normalizeWithMap(text: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = true; // trims leading whitespace
  for (let i = 0; i < text.length; i++) {
    const c = normChar(text[i]);
    if (/\s/.test(c)) {
      if (!lastWasSpace) {
        norm += " ";
        map.push(i);
        lastWasSpace = true;
      }
      continue;
    }
    norm += c;
    map.push(i);
    lastWasSpace = false;
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

export function normalize(text: string): string {
  return normalizeWithMap(text).norm;
}

/** Strips quote marks and trailing punctuation the AI sometimes adds. */
export function cleanQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/^\.{3}|\.{3}$/g, "")
    .trim();
}

/**
 * Finds a quote inside the request, ignoring case, spacing and quote styles.
 * Returns the position in the ORIGINAL text, or null if it is not there.
 */
export function findQuote(text: string, quote: string): { start: number; end: number } | null {
  const q = normalize(cleanQuote(quote));
  if (q.length < 2) return null;
  const { norm, map } = normalizeWithMap(text);
  const at = norm.indexOf(q);
  if (at === -1) return null;
  return { start: map[at], end: map[at + q.length - 1] + 1 };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Builds a case-insensitive regex that matches a word or phrase as whole words. */
export function wordRegex(term: string): RegExp {
  const body = escapeRegex(term).replace(/\s+/g, "\\s+");
  const startsWord = /^\w/.test(term);
  const endsWord = /\w$/.test(term);
  return new RegExp(`${startsWord ? "\\b" : ""}${body}${endsWord ? "\\b" : ""}`, "gi");
}

/** All matches of a word or phrase, with positions in the original text. */
export function findTerm(text: string, term: string): { start: number; end: number; match: string }[] {
  const re = wordRegex(term);
  const out: { start: number; end: number; match: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ start: m.index, end: m.index + m[0].length, match: m[0] });
  }
  return out;
}

/** The sentence (or line) that contains the given position. */
export function sentenceAt(text: string, pos: number): string {
  const before = text.slice(0, pos);
  const after = text.slice(pos);
  const startMatch = before.match(/[^.!?\n]*$/);
  const endMatch = after.match(/^[^.!?\n]*[.!?]?/);
  const sentence = (startMatch ? startMatch[0] : "") + (endMatch ? endMatch[0] : "");
  return sentence.trim();
}
