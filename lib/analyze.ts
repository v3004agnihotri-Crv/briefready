import { DECISIONS, PRIORITY_ORDER, VAGUE_TERMS, decisionFor, vagueQuestion, vagueReason } from "./rules";
import { cleanQuote, findQuote, findTerm } from "./text";
import type { AiPoint, Category, Priority, Review, ReviewPoint } from "./types";

let counter = 0;
const nextId = () => `p${++counter}`;

function priorityFor(category: Category): Priority {
  return decisionFor(category)?.priority ?? "medium";
}

interface Span {
  start: number;
  end: number;
}
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Finds every vague word in the request; longer phrases win over words inside them. */
export function findVague(text: string) {
  const hits: { start: number; end: number; match: string; kind: (typeof VAGUE_TERMS)[number]["kind"] }[] = [];
  const sorted = [...VAGUE_TERMS].sort((a, b) => b.term.length - a.term.length);
  for (const { term, kind } of sorted) {
    for (const m of findTerm(text, term)) {
      if (hits.some((h) => overlaps(h, m))) continue;
      hits.push({ ...m, kind });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

/** First place in the request that mentions a decision, if any. */
export function detectDecision(text: string, detect: (string | RegExp)[]): Span | null {
  let best: Span | null = null;
  for (const d of detect) {
    let span: Span | null = null;
    if (typeof d === "string") {
      const m = findTerm(text, d)[0];
      if (m) span = m;
    } else {
      const m = new RegExp(d.source, d.flags.replace("g", "")).exec(text);
      if (m) span = { start: m.index, end: m.index + m[0].length };
    }
    if (span && (!best || span.start < best.start)) best = span;
  }
  return best;
}

/**
 * The trust layer. Takes the AI's suggestions (or none) and the request,
 * and returns points where:
 * - Confirmed points always have a quote that is really in the request,
 * - vague words are always flagged,
 * - every unsettled decision is listed as Missing.
 */
export function analyze(text: string, aiPoints: AiPoint[] | null): Review {
  const points: ReviewPoint[] = [];
  const vague = findVague(text);
  const aiUsed = aiPoints !== null;

  // 1. Check every AI point against the request.
  for (const p of aiPoints ?? []) {
    const quote = cleanQuote(p.quote);
    // Contact details are not requirements: skip points built on hidden emails, phones or links.
    if (/\[(EMAIL|PHONE|LINK)_\d+\]/.test(quote)) continue;
    const found = findQuote(text, quote);
    let label: ReviewPoint["label"] = p.label;
    let reason = p.label === "unclear" ? p.why_unclear || "Wording is not specific" : undefined;

    if (!found) {
      label = "unclear";
      reason = "Quote not found in the request, so this cannot be confirmed";
    } else if (label === "confirmed") {
      // A confirmed deadline, budget, page count or revision count must not rest on a vague word.
      const vagueInside = vague.find((v) => overlaps(v, found));
      const quantity = ["deadline", "budget", "pages", "revisions"].includes(p.category);
      if (vagueInside && quantity && (vagueInside.kind === "time" || vagueInside.kind === "size")) {
        label = "unclear";
        reason = `Depends on the vague word "${vagueInside.match}"`;
      }
    }

    points.push({
      id: nextId(),
      category: p.category,
      text: p.point.trim(),
      quote: found ? text.slice(found.start, found.end) : quote,
      label,
      reason,
      source: "ai",
      verified: Boolean(found),
      question: label === "unclear" ? p.question?.trim() || undefined : undefined,
      priority: priorityFor(p.category),
    });
  }

  // 2. Flag vague words the AI did not already cover.
  for (const v of vague) {
    const covered = points.some((p) => {
      if (p.label !== "unclear" || !p.verified) return false;
      const at = findQuote(text, p.quote);
      return at ? overlaps(at, v) : false;
    });
    if (covered) continue;
    points.push({
      id: nextId(),
      category: v.kind === "time" ? "deadline" : v.kind === "quality" ? "design" : "other",
      text: `Vague wording: "${v.match}"`,
      quote: v.match,
      label: "unclear",
      reason: vagueReason(v.kind),
      source: "rules",
      verified: true,
      question: vagueQuestion(v.kind, v.match),
      priority: v.kind === "time" ? "blocker" : v.kind === "size" ? "high" : "medium",
    });
  }

  // 3. Every decision the request does not settle.
  for (const d of DECISIONS) {
    const confirmed = points.some((p) => p.category === d.key && p.label === "confirmed");
    const unclear = points.some((p) => p.category === d.key && p.label === "unclear");
    if (confirmed || unclear) continue;

    const mention = detectDecision(text, d.detect);
    if (mention) {
      // Mentioned but no checked point settles it: ask rather than assume.
      points.push({
        id: nextId(),
        category: d.key,
        text: `Mentioned but not settled: ${d.name}`,
        quote: text.slice(mention.start, mention.end),
        label: "unclear",
        reason: aiUsed ? "Mentioned, but no specific detail was confirmed" : "Mentioned; check the details yourself (AI review unavailable)",
        source: "rules",
        verified: true,
        question: d.question,
        priority: d.priority,
      });
    } else {
      points.push({
        id: nextId(),
        category: d.key,
        text: `Not stated: ${d.name}`,
        quote: "",
        label: "missing",
        reason: "The request does not say this",
        source: "rules",
        verified: false,
        question: d.question,
        priority: d.priority,
      });
    }
  }

  const order = { confirmed: 0, unclear: 1, missing: 2 };
  points.sort((a, b) => order[a.label] - order[b.label] || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  return {
    points,
    aiUsed,
    notice: aiUsed ? undefined : "AI review is unavailable, so this is a rule-based review: vague words and missing decisions only.",
  };
}

/* ---------- Turning points into the brief, checklist and questions ---------- */

export interface BriefField {
  key: string;
  label: string;
  value: string;
}

export const TBC = "To be confirmed";

const BRIEF_FIELDS: { key: string; label: string; categories: Category[] }[] = [
  { key: "deliverable", label: "Deliverable", categories: ["deliverable"] },
  { key: "pages", label: "Pages / screens", categories: ["pages"] },
  { key: "features", label: "Features", categories: ["features"] },
  { key: "content", label: "Content provided by", categories: ["content"] },
  { key: "design", label: "Design reference", categories: ["design"] },
  { key: "devices", label: "Devices", categories: ["devices"] },
  { key: "deadline", label: "Deadline", categories: ["deadline"] },
  { key: "budget", label: "Budget", categories: ["budget"] },
  { key: "revisions", label: "Revisions", categories: ["revisions"] },
  { key: "hosting", label: "Hosting / domain", categories: ["hosting"] },
  { key: "done", label: "Done when", categories: ["done"] },
  { key: "constraint", label: "Other constraints", categories: ["constraint", "other"] },
];

/** Only Confirmed points reach the brief. Everything else reads "To be confirmed". */
export function buildBrief(points: ReviewPoint[]): BriefField[] {
  return BRIEF_FIELDS.map((f) => {
    const values = points.filter((p) => p.label === "confirmed" && f.categories.includes(p.category)).map((p) => p.text);
    return { key: f.key, label: f.label, value: values.length ? values.join("; ") : TBC };
  }).filter((f) => f.key !== "constraint" || f.value !== TBC);
}

export function buildChecklist(points: ReviewPoint[]): string[] {
  return points
    .filter((p) => p.label === "confirmed" && ["deliverable", "pages", "features", "content", "devices", "hosting"].includes(p.category))
    .map((p) => p.text);
}

export function buildQuestions(points: ReviewPoint[], max = 8): string[] {
  const seen = new Set<string>();
  return points
    .filter((p) => p.label !== "confirmed" && p.question)
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || (a.label === "missing" ? 0 : 1) - (b.label === "missing" ? 0 : 1))
    .map((p) => p.question as string)
    .filter((q) => {
      const k = q.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, max);
}

export function briefToText(fields: BriefField[], checklist: string[], questions: string[]): string {
  const lines = ["PROJECT BRIEF (DRAFT)", ""];
  for (const f of fields) lines.push(`${f.label}: ${f.value || TBC}`);
  lines.push("", "DELIVERABLES");
  if (checklist.length) checklist.forEach((c) => lines.push(`[ ] ${c}`));
  else lines.push(TBC);
  lines.push("", "QUESTIONS FOR THE CLIENT");
  questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
  return lines.join("\n");
}
