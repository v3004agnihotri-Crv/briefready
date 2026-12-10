import { describe, expect, it } from "vitest";
import { analyze, buildBrief, buildQuestions, TBC } from "../lib/analyze";
import { validatePoints } from "../lib/ai";
import { mask, unmask } from "../lib/redact";
import { findQuote } from "../lib/text";
import type { AiPoint } from "../lib/types";

const byLabel = (r: ReturnType<typeof analyze>, label: string) => r.points.filter((p) => p.label === label);

describe("quote finder", () => {
  it("finds quotes ignoring case, spacing and quote style", () => {
    const text = "Need a  5-page site for my “Bakery”.";
    expect(findQuote(text, "5-PAGE site")).not.toBeNull();
    expect(findQuote(text, '"bakery"')).not.toBeNull();
    const at = findQuote(text, "5-page site")!;
    expect(text.slice(at.start, at.end)).toBe("5-page site");
  });
  it("rejects quotes that are not in the request", () => {
    expect(findQuote("Build a website", "with a contact form")).toBeNull();
  });
});

describe("trust layer", () => {
  it("downgrades a Confirmed point whose quote is not in the request", () => {
    const ai: AiPoint[] = [{ category: "features", point: "Contact form", quote: "with a contact form", label: "confirmed" }];
    const r = analyze("Build a website for my shop.", ai);
    const p = r.points.find((x) => x.text === "Contact form")!;
    expect(p.label).toBe("unclear");
    expect(p.verified).toBe(false);
  });

  it("keeps a Confirmed point whose quote is real", () => {
    const ai: AiPoint[] = [{ category: "budget", point: "Budget is ₹15,000", quote: "Budget ₹15,000", label: "confirmed" }];
    const r = analyze("Need a bakery site. Budget ₹15,000.", ai);
    expect(r.points.find((x) => x.category === "budget")!.label).toBe("confirmed");
  });

  it("will not confirm a deadline that rests on a vague word", () => {
    const ai: AiPoint[] = [{ category: "deadline", point: "Needed quickly", quote: "quickly", label: "confirmed" }];
    const r = analyze("Build a modern website quickly.", ai);
    expect(r.points.find((x) => x.category === "deadline")!.label).toBe("unclear");
  });

  it("flags vague words and missing decisions for the classic example", () => {
    const r = analyze("Build a modern website quickly.", []);
    const unclear = byLabel(r, "unclear").map((p) => p.quote.toLowerCase());
    expect(unclear).toEqual(expect.arrayContaining(["modern", "quickly"]));
    const missing = byLabel(r, "missing").map((p) => p.category);
    expect(missing).toEqual(expect.arrayContaining(["pages", "features", "content", "budget"]));
    expect(r.points.find((p) => p.category === "deadline")!.label).toBe("unclear");
    expect(byLabel(r, "confirmed")).toHaveLength(0);
  });

  it("works without AI and says so", () => {
    const r = analyze("Make an app like Swiggy but simple. Need it ASAP.", null);
    expect(r.aiUsed).toBe(false);
    expect(r.notice).toBeTruthy();
    expect(byLabel(r, "unclear").some((p) => p.quote.toLowerCase() === "asap")).toBe(true);
  });

  it("ignores points built on hidden contact details", () => {
    const ai: AiPoint[] = [{ category: "other", point: "Call the client", quote: "Call me on [PHONE_1]", label: "confirmed" }];
    const r = analyze("Need a site. Call me on [PHONE_1].", ai);
    expect(r.points.some((p) => p.text === "Call the client")).toBe(false);
  });

  it("does not treat 'About page' as a vague word", () => {
    const r = analyze("Pages: Home, About, Contact.", []);
    expect(r.points.some((p) => p.quote.toLowerCase() === "about")).toBe(false);
  });
});

describe("brief", () => {
  it("uses only Confirmed points and marks the rest To be confirmed", () => {
    const ai: AiPoint[] = [
      { category: "pages", point: "5 pages: Home, Menu, About, Gallery, Contact", quote: "5-page site", label: "confirmed" },
      { category: "deadline", point: "Something soon", quote: "made up words", label: "confirmed" },
    ];
    const r = analyze("Need a 5-page site for my bakery.", ai);
    const brief = buildBrief(r.points);
    expect(brief.find((f) => f.key === "pages")!.value).toContain("5 pages");
    expect(brief.find((f) => f.key === "deadline")!.value).toBe(TBC);
    expect(brief.find((f) => f.key === "budget")!.value).toBe(TBC);
  });

  it("puts blocker questions first and caps the list", () => {
    const r = analyze("Build a modern website quickly.", []);
    const qs = buildQuestions(r.points);
    expect(qs.length).toBeLessThanOrEqual(8);
    expect(qs.length).toBeGreaterThan(3);
  });
});

describe("privacy", () => {
  it("hides emails, phones and links, then restores them", () => {
    const text = "Mail a@b.com or call +91 98765 43210, see https://example.com";
    const m = mask(text);
    expect(m.text).not.toContain("a@b.com");
    expect(m.text).not.toContain("98765");
    expect(m.text).not.toContain("example.com");
    expect(unmask(m.text, m.map)).toBe(text);
  });
});

describe("AI output validation", () => {
  it("drops malformed points", () => {
    const pts = validatePoints({
      points: [
        { category: "features", point: "Login", quote: "login", label: "confirmed" },
        { category: "features", point: "", quote: "x", label: "confirmed" },
        { category: "weird", point: "Thing", quote: "thing", label: "unclear" },
        { point: "No label", quote: "q" },
        "garbage",
      ],
    });
    expect(pts).toHaveLength(2);
    expect(pts[1].category).toBe("other");
  });
  it("rejects a response without a points list", () => {
    expect(() => validatePoints({ nope: 1 })).toThrow();
  });
});
