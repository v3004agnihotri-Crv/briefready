"use client";

import { useMemo, useRef, useState } from "react";
import { TBC, briefToText, buildBrief, buildChecklist, buildQuestions, type BriefField } from "@/lib/analyze";
import { MAX_CHARS } from "@/lib/limits";
import { mask, unmask } from "@/lib/redact";
import { findQuote } from "@/lib/text";
import type { Label, ReviewPoint } from "@/lib/types";

const EXAMPLES = [
  "Hi! Build a modern website for my cafe quickly. Need a menu page and a few photos, and it should look premium. Call me on 98765 43210.",
  "Need a 5-page site for my bakery: Home, Menu, About, Gallery, Contact. Live by 20 Jan. Budget ₹15,000. I will send the photos and text.",
  "Make an app like Swiggy but simple. Should have login and payments. Need it ASAP.",
];

type Tab = "points" | "brief" | "checklist" | "questions";

const LABEL_TEXT: Record<Label, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const LABEL_ICON: Record<Label, string> = { confirmed: "✓", unclear: "?", missing: "!" };

interface ChecklistItem {
  text: string;
  done: boolean;
}

export default function Home() {
  const [input, setInput] = useState("");
  const [original, setOriginal] = useState("");
  const [points, setPoints] = useState<ReviewPoint[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("points");
  const [brief, setBrief] = useState<BriefField[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const exampleIdx = useRef(0);

  function rebuild(ps: ReviewPoint[]) {
    setBrief(buildBrief(ps));
    setChecklist(buildChecklist(ps).map((text) => ({ text, done: false })));
    setQuestions(buildQuestions(ps));
    setStale(false);
  }

  async function review() {
    const text = input.trim();
    setError(null);
    if (!text) return setError("Please paste a project request first.");
    if (text.length > MAX_CHARS) return setError(`Please keep the request under ${MAX_CHARS} characters.`);
    setLoading(true);
    try {
      const masked = mask(text);
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: masked.text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Something went wrong. Please try again.");
      const restore = (s?: string) => (s ? unmask(s, masked.map) : s);
      const ps: ReviewPoint[] = (data.points as ReviewPoint[]).map((p) => ({
        ...p,
        text: restore(p.text) as string,
        quote: restore(p.quote) as string,
        reason: restore(p.reason),
        question: restore(p.question),
      }));
      setOriginal(text);
      setPoints(ps);
      setNotice(data.notice ?? null);
      setProvider(data.provider ?? null);
      rebuild(ps);
      setTab("points");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function changeLabel(id: string, label: Label) {
    setPoints((ps) => (ps ? ps.map((p) => (p.id === id ? { ...p, label } : p)) : ps));
    setStale(true);
  }

  function loadExample() {
    setInput(EXAMPLES[exampleIdx.current % EXAMPLES.length]);
    exampleIdx.current++;
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setToast(`${what} copied`);
    setTimeout(() => setToast(null), 1800);
  }

  const counts = useMemo(() => {
    const c = { confirmed: 0, unclear: 0, missing: 0 };
    points?.forEach((p) => c[p.label]++);
    return c;
  }, [points]);

  // Highlight cited phrases in the original request.
  const segments = useMemo(() => {
    if (!points || !original) return [];
    const spans: { start: number; end: number; label: Label; id: string }[] = [];
    const ordered = [...points].sort((a, b) => (a.label === "unclear" ? -1 : 1) - (b.label === "unclear" ? -1 : 1));
    for (const p of ordered) {
      if (!p.verified || !p.quote || p.label === "missing") continue;
      const at = findQuote(original, p.quote);
      if (!at) continue;
      if (spans.some((s) => at.start < s.end && s.start < at.end)) continue;
      spans.push({ ...at, label: p.label, id: p.id });
    }
    spans.sort((a, b) => a.start - b.start);
    const out: { text: string; label?: Label; id?: string }[] = [];
    let pos = 0;
    for (const s of spans) {
      if (s.start > pos) out.push({ text: original.slice(pos, s.start) });
      out.push({ text: original.slice(s.start, s.end), label: s.label, id: s.id });
      pos = s.end;
    }
    if (pos < original.length) out.push({ text: original.slice(pos) });
    return out;
  }, [points, original]);

  const briefText = briefToText(
    brief,
    checklist.map((c) => c.text),
    questions,
  );
  const checklistText = checklist.map((c) => `[${c.done ? "x" : " "}] ${c.text}`).join("\n") || TBC;
  const questionsText = questions.map((q, i) => `${i + 1}. ${q}`).join("\n");

  return (
    <main>
      <header className="top">
        <div>
          <h1>BriefReady</h1>
          <p className="tagline">Know what the client said, what they didn&apos;t, and what to ask, before you start.</p>
        </div>
        <p className="privacy">Nothing is saved. Emails, phone numbers and links are hidden before the text reaches the AI.</p>
      </header>

      <section className="input card">
        <label htmlFor="req" className="input-label">
          Paste one project request (from chat or email)
        </label>
        <textarea
          id="req"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. Build a modern website for my cafe quickly…"
          rows={6}
        />
        <div className="input-bar">
          <span className={input.length > MAX_CHARS ? "count over" : "count"}>
            {input.length} / {MAX_CHARS}
          </span>
          <div className="buttons">
            <button className="ghost" onClick={loadExample} type="button">
              Try an example
            </button>
            {input && (
              <button className="ghost" onClick={() => setInput("")} type="button">
                Clear
              </button>
            )}
            <button className="primary" onClick={review} disabled={loading} type="button">
              {loading ? "Reviewing… (about 10 s)" : "Review request"}
            </button>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      {points && (
        <>
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          <div className="summary">
            <span className="pill confirmed">
              {LABEL_ICON.confirmed} {counts.confirmed} Confirmed
            </span>
            <span className="pill unclear">
              {LABEL_ICON.unclear} {counts.unclear} Unclear
            </span>
            <span className="pill missing">
              {LABEL_ICON.missing} {counts.missing} Missing
            </span>
            {provider && <span className="via">AI draft by {provider}, checked by BriefReady</span>}
            <button className="ghost small" onClick={() => copy(briefText, "Brief, checklist and questions")}>
              Copy all
            </button>
          </div>

          <div className="grid">
            <section className="card original">
              <h2>Original request</h2>
              <p className="hint">Highlighted words are what each point is based on.</p>
              <div className="original-text">
                {segments.map((s, i) =>
                  s.label ? (
                    <mark
                      key={i}
                      className={`hl ${s.label} ${active === s.id ? "on" : ""}`}
                      onMouseEnter={() => setActive(s.id ?? null)}
                      onMouseLeave={() => setActive(null)}
                    >
                      {s.text}
                    </mark>
                  ) : (
                    <span key={i}>{s.text}</span>
                  ),
                )}
              </div>
            </section>

            <section className="card review">
              <div className="tabs" role="tablist">
                {(["points", "brief", "checklist", "questions"] as Tab[]).map((t) => (
                  <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "tab on" : "tab"} onClick={() => setTab(t)}>
                    {t === "points" ? "Review" : t === "brief" ? "Brief" : t === "checklist" ? "Checklist" : "Questions"}
                  </button>
                ))}
              </div>

              {stale && tab !== "points" && (
                <div className="stale">
                  You changed some labels.
                  <button className="link" onClick={() => points && rebuild(points)}>
                    Rebuild from labels
                  </button>
                </div>
              )}

              {tab === "points" && (
                <ul className="points">
                  {points.map((p) => (
                    <li
                      key={p.id}
                      className={`point ${p.label} ${active === p.id ? "on" : ""}`}
                      onMouseEnter={() => setActive(p.id)}
                      onMouseLeave={() => setActive(null)}
                    >
                      <div className="point-head">
                        <span className={`badge ${p.label}`}>
                          {LABEL_ICON[p.label]} {LABEL_TEXT[p.label]}
                        </span>
                        <span className="cat">{p.category}</span>
                        <select
                          aria-label="Change label"
                          value={p.label}
                          onChange={(e) => changeLabel(p.id, e.target.value as Label)}
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="unclear">Unclear</option>
                          <option value="missing">Missing</option>
                        </select>
                      </div>
                      <p className="point-text">{p.text}</p>
                      {p.quote && (
                        <p className="quote">
                          “{p.quote}”{!p.verified && <span className="warn"> (quote not found)</span>}
                        </p>
                      )}
                      {p.reason && p.label !== "confirmed" && <p className="reason">{p.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}

              {tab === "brief" && (
                <div className="panel">
                  <p className="hint">Built only from Confirmed points. Edit anything before you copy.</p>
                  {brief.map((f, i) => (
                    <label key={f.key} className="field">
                      <span>{f.label}</span>
                      <input
                        className={f.value === TBC ? "tbc" : ""}
                        value={f.value}
                        onChange={(e) => setBrief((b) => b.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                      />
                    </label>
                  ))}
                  <div className="actions">
                    <button className="primary" onClick={() => copy(briefText, "Full brief")}>
                      Copy full brief
                    </button>
                  </div>
                </div>
              )}

              {tab === "checklist" && (
                <div className="panel">
                  <p className="hint">Deliverables the client confirmed. Add or edit items as needed.</p>
                  {checklist.length === 0 && <p className="empty">No confirmed deliverables yet. {TBC}.</p>}
                  <ul className="checklist">
                    {checklist.map((c, i) => (
                      <li key={i}>
                        <input
                          type="checkbox"
                          aria-label="Done"
                          checked={c.done}
                          onChange={(e) => setChecklist((l) => l.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))}
                        />
                        <input
                          value={c.text}
                          onChange={(e) => setChecklist((l) => l.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                        />
                        <button className="link" aria-label="Remove item" onClick={() => setChecklist((l) => l.filter((_, j) => j !== i))}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="actions">
                    <button className="ghost" onClick={() => setChecklist((l) => [...l, { text: "", done: false }])}>
                      Add item
                    </button>
                    <button className="primary" onClick={() => copy(checklistText, "Checklist")}>
                      Copy checklist
                    </button>
                  </div>
                </div>
              )}

              {tab === "questions" && (
                <div className="panel">
                  <p className="hint">Most important first. Edit, then copy and send to your client.</p>
                  <ol className="questions">
                    {questions.map((q, i) => (
                      <li key={i}>
                        <textarea
                          rows={2}
                          value={q}
                          onChange={(e) => setQuestions((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                        />
                        <button className="link" aria-label="Remove question" onClick={() => setQuestions((l) => l.filter((_, j) => j !== i))}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="actions">
                    <button className="ghost" onClick={() => setQuestions((l) => [...l, ""])}>
                      Add question
                    </button>
                    <button className="primary" onClick={() => copy(questionsText, "Questions")}>
                      Copy questions
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <footer>
        BriefReady is a draft tool: always check the result before sending it. Built for CodeElitePune 2026.
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
