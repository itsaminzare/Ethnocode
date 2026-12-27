// Copyright (c) 2026 Mohammadamin Zare. All rights reserved. See LICENSE.
// Vercel serverless function: forwards requests from the workspace to the Claude API.
// The API key stays on the server (Vercel environment variable ANTHROPIC_API_KEY).

// The cheapest current Claude model. The server picks it, so nobody can ask for a dearer one.
const MODEL = "claude-haiku-5-5";
const MAX_TOKENS_CAP = 4000;
const MAX_INPUT_CHARS = 120000;

// The key pays for every request, so this only does EthnoCode's two jobs, only for EthnoCode's own pages,
// and only so often. app.js must use these same two instructions.
const JOBS = new Set([
  "You are an experienced qualitative researcher doing open coding on ethnographic field notes and interview transcripts. You reply with JSON only, no other text.",
  "You are an experienced qualitative researcher doing axial coding across a set of field notes. You reply with JSON only, no other text.",
]);
const HOUR = 3600e3;
const PER_VISITOR_HOUR = Number(process.env.VISITOR_HOURLY_LIMIT) || 30;
const ALL_DAY = Number(process.env.DAILY_LIMIT) || 100;
// Kept in memory, so each running copy of this function counts separately: a brake, not a guarantee.
// The firm ceiling is the monthly spend limit set in the Anthropic console.
const hits = new Map();
let day = "", total = 0;
function overLimit(ip) {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10);
  if (day !== today) { day = today; total = 0; }
  if (hits.size > 5000) for (const [k, l] of hits) if (now - l[l.length - 1] > HOUR) hits.delete(k);
  const list = (hits.get(ip) || []).filter((t) => now - t < HOUR);
  if (list.length >= PER_VISITOR_HOUR) return "You've generated a lot of codes in the last hour. Try again a little later.";
  if (total >= ALL_DAY) return "EthnoCode has reached its limit for today. Try again tomorrow.";
  list.push(now); hits.set(ip, list); total++;
  return null;
}
function fromOurPages(req) {
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!fromOurPages(req)) {
    res.status(403).json({ error: "This only works from the EthnoCode workspace." });
    return;
  }

  const apiKey = (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is not set. Add it in Vercel under Settings, Environment Variables, then redeploy.");
    res.status(503).json({ error: "Code generation is switched off at the moment." });
    return;
  }

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body) || {}; } catch { body = {}; }
  }

  const text = Array.isArray(body.messages) && body.messages.length === 1 && body.messages[0]?.role === "user" ? body.messages[0].content : null;
  if (typeof text !== "string" || !text.trim() || !JOBS.has(body.system)) {
    res.status(400).json({ error: "That request isn't one EthnoCode makes." });
    return;
  }
  if (text.length > MAX_INPUT_CHARS) {
    res.status(413).json({ error: "This note is too long to code in one go. Split it into shorter notes." });
    return;
  }

  // Vercel sets this header itself, so a visitor can't make it up
  const limit = overLimit(String(req.headers["x-vercel-forwarded-for"] || req.headers["x-real-ip"] || req.socket?.remoteAddress || "?"));
  if (limit) {
    res.status(429).json({ error: limit });
    return;
  }

  const payload = {
    model: MODEL,
    thinking: { type: "disabled" }, // thinking is billed too, and these two jobs don't need it
    max_tokens: Math.min(Math.max(1, Number(body.max_tokens) || 1000), MAX_TOKENS_CAP),
    system: body.system,
    messages: [{ role: "user", content: text }],
  };

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(payload),
    });
    const raw = await upstream.text();
    let data = null;
    try { data = JSON.parse(raw); } catch {}
    if (!upstream.ok || !data) {
      // Details go to the owner's logs, not to visitors
      console.error("Anthropic API error", upstream.status, data?.error || raw.slice(0, 500));
      const busy = upstream.status === 429 || upstream.status === 529;
      res.status(busy ? 503 : 502).json({ error: busy ? "Claude is busy. Try again in a minute." : "Claude couldn't answer just now. Try again later." });
      return;
    }
    res.status(200).json({ content: data.content, stop_reason: data.stop_reason });
  } catch (err) {
    console.error("Upstream request failed", err);
    res.status(502).json({ error: "Couldn't reach Claude. Try again in a minute." });
  }
}
