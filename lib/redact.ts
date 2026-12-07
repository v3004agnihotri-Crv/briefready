/**
 * Hides emails, phone numbers and links before the text is sent to the AI,
 * and puts them back afterwards. Runs in the browser.
 */

const PATTERNS: { kind: string; re: RegExp }[] = [
  { kind: "EMAIL", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  { kind: "LINK", re: /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi },
  // Phone numbers: 10+ digits, allowing spaces, dashes, brackets and a leading +.
  { kind: "PHONE", re: /(?:\+?\d[\d\s\-()]{8,}\d)/g },
];

export interface Masked {
  text: string;
  /** placeholder → original value */
  map: Record<string, string>;
}

export function mask(text: string): Masked {
  const map: Record<string, string> = {};
  const counts: Record<string, number> = {};
  let out = text;
  for (const { kind, re } of PATTERNS) {
    out = out.replace(re, (match) => {
      if (kind === "PHONE" && match.replace(/\D/g, "").length < 10) return match;
      const existing = Object.entries(map).find(([, v]) => v === match);
      if (existing) return existing[0];
      counts[kind] = (counts[kind] ?? 0) + 1;
      const key = `[${kind}_${counts[kind]}]`;
      map[key] = match;
      return key;
    });
  }
  return { text: out, map };
}

export function unmask(text: string, map: Record<string, string>): string {
  let out = text;
  for (const [key, value] of Object.entries(map)) {
    out = out.split(key).join(value);
  }
  return out;
}
