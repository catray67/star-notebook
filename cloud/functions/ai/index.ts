// Passes a signed-in learner's request to the AI. The key stays here, on the server.
// Prompts and photos are passed on and never stored or logged. Only the cost is kept.
const env = (k: string) => Deno.env.get(k) ?? "";
const base = env("SUPABASE_URL"), upstream = env("AI_BASE") || "https://api.openai.com/v1/";
const secret = (() => {
  try { const all = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}"); if (all.default) return all.default as string; } catch { /* older projects */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
})();
const sites = (env("SITE_ORIGINS") || "https://catray67.github.io").split(",");
const own = { apikey: secret, "Content-Type": "application/json", ...(secret.startsWith("sb_") ? {} : { Authorization: "Bearer " + secret }) };
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": sites.includes(o) ? o : sites[0], "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
};
const models: Record<string, string[]> = {
  read: ["gpt-6.2-sol", "gpt-6.1-sol", "gpt-6.3-astra", "gpt-6-sol"],
  solve: ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6-astra", "gpt-6.2-sol"],
  check: ["gpt-6.2-sol", "gpt-6.1-sol", "gpt-6-sol", "gpt-6.3-astra"],
};
// US dollars per million tokens, in and out.
const price = (m: string) => /astra/.test(m) ? [8, 40] : /terra/.test(m) ? [1, 5] : /luna/.test(m) ? [.1, .5] : [2, 10];
const jobs = ["circled_questions", "answer", "check", "same", "lesson", "review"];
const at: Record<string, number> = { read: 0, solve: 0, check: 0 };
// The free plan ends a request at 150 seconds. Stop a little earlier and say so.
const limit = Number(env("AI_SECONDS") || 142) * 1000;

function checked(b: any) {
  if (!models[b?.role] || !["low", "medium", "high", "xhigh"].includes(b.effort) || !jobs.includes(b.name) || typeof b.schema !== "object") return null;
  if (!Array.isArray(b.content) || !b.content.length || b.content.length > 12) return null;
  const content = [];
  for (const c of b.content) {
    if (c?.type === "input_text" && typeof c.text === "string" && c.text.length < 60000) content.push({ type: "input_text", text: c.text });
    else if (c?.type === "input_image" && /^data:image\/jpeg;base64,/.test(c.image_url ?? "") && ["high", "original", "low", "auto"].includes(c.detail)) content.push({ type: "input_image", image_url: c.image_url, detail: c.detail });
    else return null;
  }
  return { content, effort: b.effort === "xhigh" ? (env("AI_DEEP") || "high") : b.effort };
}
async function settle(ticket: string, usd: number) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(base + "/rest/v1/rpc/ai_end", { method: "POST", headers: own, body: JSON.stringify({ ticket, usd: Math.round(usd * 1e5) / 1e5 }) }).catch(() => null);
    if (r?.ok) { await r.body?.cancel(); return; }
  }
  console.error("cost not saved");
}
async function measure(body: ReadableStream<Uint8Array>, ticket: string, model: string, inTime: <T>(p: Promise<T>) => Promise<T>) {
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = "", usd = -1, seen = 0;
  try {
    for (;;) {
      const { value, done } = await inTime(reader.read());
      if (done) break;
      seen += value.length;
      buf += dec.decode(value, { stream: true });
      const end = buf.lastIndexOf("\n");
      if (end < 0) continue;
      const part = buf.slice(0, end); buf = buf.slice(end + 1);
      if (!/"type":\s*"response\.(completed|incomplete|failed)"/.test(part)) continue;
      for (const line of part.split("\n")) {
        if (!line.startsWith("data:") || !/"type":\s*"response\.(completed|incomplete|failed)"/.test(line)) continue;
        const u = JSON.parse(line.slice(5)).response?.usage, [i, o] = price(model);
        if (u) usd = (u.input_tokens * i + u.output_tokens * o) / 1e6;
      }
    }
  } catch { reader.cancel().catch(() => {}); /* cut off: charge the estimate below */ }
  await settle(ticket, usd >= 0 ? usd : seen ? 0.2 : 0.05);
}

Deno.serve(async (req) => {
  const head = cors(req), say = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { ...head, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
  if (req.method !== "POST") return say(405, "bad");
  const who = req.headers.get("authorization") ?? "", key = env("OPENAI_API_KEY");
  if (!/^Bearer .{40,}/.test(who)) return say(401, "signed_out");
  if (!key) return say(503, "no_key");
  const text = await req.text();
  if (text.length > 24_000_000) return say(413, "big");
  let raw: any, good: ReturnType<typeof checked>;
  try { raw = JSON.parse(text); good = checked(raw); } catch { return say(400, "bad"); }
  if (!good) return say(400, "bad");
  // The database checks the sign-in and the allowance in one step.
  const start = await fetch(base + "/rest/v1/rpc/ai_begin", { method: "POST", headers: { apikey: req.headers.get("apikey") || secret, Authorization: who, "Content-Type": "application/json" }, body: JSON.stringify({ kind: raw.name }) });
  if (!start.ok) { const t = await start.text(); return say(start.status === 401 || /signed_out/.test(t) ? 401 : /denied/.test(t) ? 403 : 500, start.status === 401 || /signed_out/.test(t) ? "signed_out" : "denied"); }
  const pass = await start.json();
  if (pass.error) return say(pass.error === "busy" ? 429 : 402, pass.error);

  // Aborting does not always reach an answer that has started to arrive, so both readers also watch the clock.
  const stop = new AbortController();
  let ring = () => {};
  const late = new Promise<never>((_, no) => { ring = () => no(new Error("too_slow")); });
  late.catch(() => {});
  const inTime = <T>(p: Promise<T>) => Promise.race([p, late]);
  const timer = setTimeout(() => { ring(); stop.abort(); }, limit);
  try {
    let res: Response | null = null, model = "";
    for (; at[raw.role] < models[raw.role].length; at[raw.role]++) {
      model = models[raw.role][at[raw.role]];
      res = await fetch(upstream + "responses", { method: "POST", signal: stop.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({ model, store: false, stream: true, reasoning: { effort: good.effort }, max_output_tokens: 48000,
          input: [{ role: "user", content: good.content }], text: { format: { type: "json_schema", name: raw.name, strict: true, schema: raw.schema } } }) });
      if (res.ok) break;
      const err = (await res.json().catch(() => ({}))).error ?? {}, note = String(err.code ?? err.type ?? "") + " " + String(err.message ?? "");
      if (/model_not_found|does not have access to model|model .* does not exist/i.test(note) && at[raw.role] < models[raw.role].length - 1) continue;
      clearTimeout(timer); await settle(pass.ticket, 0);
      console.error("ai", res.status, String(err.code ?? err.type ?? "").slice(0, 60));
      if (/quota|billing|insufficient|credits?|spending.limit|budget/i.test(note)) return say(402, "all");
      if (res.status === 400 && /detail/i.test(note)) return say(400, "detail");
      return say(res.status === 429 ? 429 : 502, res.status === 429 ? "busy" : "ai");
    }
    if (!res?.ok || !res.body) { clearTimeout(timer); await settle(pass.ticket, 0); return say(502, "ai"); }
    const [out, count] = res.body.tee();
    const job = measure(count, pass.ticket, model, inTime).finally(() => clearTimeout(timer));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(job);
    const reader = out.getReader();
    const relay = new ReadableStream<Uint8Array>({
      async pull(c) {
        try { const { value, done } = await inTime(reader.read()); if (done) c.close(); else c.enqueue(value); }
        catch { reader.cancel().catch(() => {}); c.enqueue(new TextEncoder().encode('\n\ndata: {"type":"error","error":{"code":"too_slow"}}\n\n')); c.close(); }
      },
      cancel() { return reader.cancel(); },
    });
    return new Response(relay, { status: 200, headers: { ...head, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" } });
  } catch {
    clearTimeout(timer); await settle(pass.ticket, 0.05);
    return say(504, "too_slow");
  }
});
