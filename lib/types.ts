export type Label = "confirmed" | "unclear" | "missing";

export const CATEGORIES = [
  "deliverable",
  "pages",
  "features",
  "content",
  "deadline",
  "budget",
  "done",
  "revisions",
  "hosting",
  "devices",
  "design",
  "constraint",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type Priority = "blocker" | "high" | "medium" | "low";

/** A point as suggested by the AI, before the code checks it. */
export interface AiPoint {
  category: Category;
  point: string;
  quote: string;
  label: "confirmed" | "unclear";
  why_unclear?: string;
  question?: string;
}

/** A point after the trust layer has checked it. */
export interface ReviewPoint {
  id: string;
  category: Category;
  text: string;
  /** Exact words from the request. Empty for Missing points. */
  quote: string;
  label: Label;
  /** Why the point is Unclear or Missing, in plain words. */
  reason?: string;
  source: "ai" | "rules";
  /** True when the quote was found in the request. */
  verified: boolean;
  question?: string;
  priority: Priority;
}

export interface Review {
  points: ReviewPoint[];
  aiUsed: boolean;
  notice?: string;
}
