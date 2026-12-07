import type { Category, Priority } from "./types";

/**
 * Vague words. Written by hand, matched by code, so they are flagged
 * even when the AI misses them or is not available.
 */
export interface VagueTerm {
  term: string;
  kind: "quality" | "time" | "size" | "effort";
}

const QUALITY = [
  "modern", "clean", "simple", "professional", "premium", "attractive", "beautiful",
  "user-friendly", "user friendly", "good-looking", "nice", "sleek", "minimal", "minimalist",
  "stylish", "elegant", "cool", "eye-catching", "catchy", "fancy", "unique", "world-class",
  "high quality", "high-quality", "best", "perfect", "amazing",
];
const TIME = [
  "asap", "quickly", "quick", "fast", "soon", "urgent", "urgently", "as soon as possible",
  "short time", "next week", "in a few days", "few days", "end of month", "end of the month",
  "this week", "immediately", "at the earliest",
];
const SIZE = [
  "a few", "few", "some", "basic", "small", "big", "large", "several", "etc", "and more",
  "and so on", "many", "multiple", "various", "something like", "similar to", "around", "approx",
  "approximately",
];
const EFFORT = ["easy", "just a", "only a", "quick change", "minor", "simple change", "small change"];

export const VAGUE_TERMS: VagueTerm[] = [
  ...QUALITY.map((term) => ({ term, kind: "quality" as const })),
  ...TIME.map((term) => ({ term, kind: "time" as const })),
  ...SIZE.map((term) => ({ term, kind: "size" as const })),
  ...EFFORT.map((term) => ({ term, kind: "effort" as const })),
];

export function vagueQuestion(kind: VagueTerm["kind"], word: string): string {
  switch (kind) {
    case "quality":
      return `When you say "${word}", can you share 2–3 websites or designs that match what you mean?`;
    case "time":
      return `"${word}" can mean different things. What exact date do you need this by?`;
    case "size":
      return `You wrote "${word}". Can you give an exact number or a full list?`;
    case "effort":
      return `You described this as "${word}". What exactly needs to change, so I can estimate it properly?`;
  }
}

export function vagueReason(kind: VagueTerm["kind"]): string {
  switch (kind) {
    case "quality":
      return "Style word with no shared meaning";
    case "time":
      return "Time word with no exact date";
    case "size":
      return "Amount or size is not exact";
    case "effort":
      return "Effort is assumed, not described";
  }
}

/**
 * Decisions almost every project needs. If the request does not settle one,
 * it is Missing and becomes a client question.
 */
export interface Decision {
  key: Category;
  name: string;
  /** Words or patterns that show the request at least mentions this. */
  detect: (string | RegExp)[];
  question: string;
  priority: Priority;
  /** Label for the brief. */
  field: string;
}

const MONTHS =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/i;
const WEEKDAYS = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight)\b/i;
const DATE_NUM = /\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/;
const MONEY = /(₹|\$|€|£|\brs\.?\s?\d|\binr\b|\busd\b|\b\d+(\.\d+)?\s?(k|lakh|lakhs|lac|crore)\b)/i;

export const DECISIONS: Decision[] = [
  {
    key: "deadline",
    name: "Deadline",
    detect: ["deadline", "due", "launch date", "go live", MONTHS, WEEKDAYS, DATE_NUM, /\bby\s+(the\s+)?\d/i, /\bwithin\s+\d+/i, /\bin\s+\d+\s+(days?|weeks?|months?)\b/i],
    question: "What is the exact date you need this live?",
    priority: "blocker",
    field: "Deadline",
  },
  {
    key: "budget",
    name: "Budget",
    detect: ["budget", "price", "cost", "pay", "paid", MONEY],
    question: "What budget range do you have in mind for this?",
    priority: "blocker",
    field: "Budget",
  },
  {
    key: "pages",
    name: "Pages or screens",
    detect: ["page", "pages", "screen", "screens", "section", "sections", "homepage", "home page", /\b\d+[- ]?page/i],
    question: "Which pages or screens do you need? A simple list is enough.",
    priority: "blocker",
    field: "Pages / screens",
  },
  {
    key: "features",
    name: "Main features",
    detect: [
      "form", "login", "log in", "sign up", "signup", "register", "payment", "payments", "booking",
      "appointment", "search", "gallery", "cart", "checkout", "dashboard", "chat", "blog", "admin",
      "upload", "notification", "notifications", "map", "whatsapp", "newsletter", "filter", "feature",
      "features", "function", "functionality",
    ],
    question: "What must the site or app actually do? Please list the must-have features.",
    priority: "blocker",
    field: "Features",
  },
  {
    key: "content",
    name: "Content owner",
    detect: ["content", "text", "copy", "images", "photos", "pictures", "logo", "i will send", "i'll send", "we will provide", "we'll provide", "provide"],
    question: "Who will provide the text, images and logo?",
    priority: "high",
    field: "Content provided by",
  },
  {
    key: "done",
    name: "Definition of done",
    detect: ["done", "complete", "completed", "handover", "hand over", "approve", "approval", "sign off", "sign-off", "acceptance"],
    question: "When will you consider the project finished? For example: live on your domain and approved by you.",
    priority: "high",
    field: "Done when",
  },
  {
    key: "revisions",
    name: "Revisions",
    detect: ["revision", "revisions", "rounds", "round of changes", "iterations", "edits"],
    question: "How many rounds of changes should be included?",
    priority: "medium",
    field: "Revisions",
  },
  {
    key: "hosting",
    name: "Hosting and domain",
    detect: ["hosting", "host", "hosted", "domain", "server", "deploy", "deployment"],
    question: "Do you already have a domain and hosting, or should I set them up?",
    priority: "medium",
    field: "Hosting / domain",
  },
  {
    key: "devices",
    name: "Devices",
    detect: ["mobile", "responsive", "phone", "phones", "tablet", "desktop", "android", "ios", "iphone"],
    question: "Should it work on mobile phones as well as desktop?",
    priority: "medium",
    field: "Devices",
  },
  {
    key: "design",
    name: "Design reference",
    detect: ["reference", "inspiration", "figma", "brand", "branding", "colour", "colours", "color", "colors", "theme", "similar to", "like this", "mockup", "wireframe"],
    question: "Can you share any websites, apps or designs you like, plus your brand colours?",
    priority: "low",
    field: "Design reference",
  },
];

export const PRIORITY_ORDER: Record<Priority, number> = { blocker: 0, high: 1, medium: 2, low: 3 };

export function decisionFor(category: Category): Decision | undefined {
  return DECISIONS.find((d) => d.key === category);
}
