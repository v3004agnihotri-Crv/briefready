import { NextResponse } from "next/server";
import { extractPoints } from "@/lib/ai";
import { analyze } from "@/lib/analyze";
import { MAX_CHARS } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 60;

// Simple per-IP rate limit (best effort on serverless): 10 reviews per minute.
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 10;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many reviews in a minute. Please wait a moment and try again." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const text = typeof (body as { text?: unknown })?.text === "string" ? (body as { text: string }).text : "";
  if (!text.trim()) return NextResponse.json({ error: "Please paste a project request first." }, { status: 400 });
  if (text.length > MAX_CHARS) {
    return NextResponse.json({ error: `The request is too long. Please keep it under ${MAX_CHARS} characters.` }, { status: 400 });
  }

  const { points, provider, error } = await extractPoints(text);
  if (error) console.warn("AI unavailable:", error);
  const review = analyze(text, points);
  return NextResponse.json({ ...review, provider: provider ?? null });
}
