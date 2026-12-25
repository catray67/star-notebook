// Passes a signed-in learner's request to the AI. The key stays here, on the server.
// Prompts and photos are passed on and never stored or logged. Only routing and metering data are kept.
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
const roles = new Map([["circled_questions", "read"], ["answer", "solve"], ["check", "check"],
  ["same", "check"], ["lesson", "read"], ["review", "solve"]]);
const fields: Record<string, string[]> = {
  answer: ["answer,explanation,problem,solvable"], check: ["my_answer,problem,same,solvable", "card,my_answer,problem,same,solvable"],
  same: ["same"], lesson: ["concept,hints,other_way,questions"], review: ["results"],
};
const limit = Number(env("AI_SECONDS") || 142) * 1000;

function checked(b: any) {
  if (!roles.has(b?.name) || roles.get(b.name) !== b.role || !b.schema || b.schema.type !== "object") return null;
  const keys = Object.keys(b.schema.properties || {}).sort();
  if (b.name === "circled_questions") {
    if (!keys.length || !keys.every(k => /^r[1-9]\d*$/.test(k)) || !b.schema.$defs?.question) return null;
  } else if (!fields[b.name].includes(keys.join(","))) return null;
  if (!Array.isArray(b.content) || !b.content.length || b.content.length > 12) return null;
  const content = [];
  for (const c of b.content) {
    if (c?.type === "input_text" && typeof c.text === "string" && c.text.length < 60000) content.push({ type: "input_text", text: c.text });
    else if (c?.type === "input_image" && /^data:image\/jpeg;base64,/.test(c.image_url ?? "") && ["high", "original", "low", "auto"].includes(c.detail)) content.push({ type: "input_image", image_url: c.image_url, detail: c.detail });
    else return null;
  }
  return content;
}

async function internal(name: string, args: object) {
  const r = await fetch(base + "/rest/v1/rpc/" + name, {
    method: "POST", headers: own, body: JSON.stringify(args), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) { await r.body?.cancel(); throw Error("database"); }
  return name === "ai_finish" ? r.body?.cancel() : r.json();
}

type Bill = { ticket: string; input: number; request: string | null };
type InTime = <T>(p: Promise<T>) => Promise<T>;
// Only sets money aside until the answer is measured, so a generous guess is enough.
function roughly(content: any[], schema: unknown) {
  return content.reduce((n, c) => n + (c.type === "input_image" ? 6000 : Math.ceil(c.text.length * 1.2)), Math.ceil(JSON.stringify(schema).length / 3) + 50);
}
function usage(u: any, counted: number) {
  if (!u) return null;
  const d = u.input_tokens_details ?? {}, writes = d.cache_write_tokens_details;
  const value = { counted, input: u.input_tokens, output: u.output_tokens, cached: d.cached_tokens ?? 0,
    write30: writes?.ttl_30m_tokens ?? (writes ? 0 : d.cache_write_tokens ?? 0),
    write12: writes?.ttl_12h_tokens ?? 0, reasoning: u.output_tokens_details?.reasoning_tokens ?? 0 };
  // An unfamiliar breakdown is charged at the ordinary cache-write rate instead of being left open.
  if (d.cache_write_tokens != null && value.write30 + value.write12 !== d.cache_write_tokens) { value.write30 = d.cache_write_tokens; value.write12 = 0; }
  if (value.cached + value.write30 + value.write12 > value.input) { value.cached = 0; value.write30 = value.input; value.write12 = 0; }
  return Object.values(value).every(n => Number.isSafeInteger(n) && n >= 0 && n < 100000000) ? value : null;
}
async function settle(bill: Bill, result: string, reply?: any) {
  const args = { p_ticket: bill.ticket, p_result: result, p_request: bill.request,
    p_usage: !reply?.service_tier || reply.service_tier === "default" ? usage(reply?.usage, bill.input) : null,
    p_served: reply?.model ?? null, p_response: reply?.id ?? null };
  for (let i = 0; i < 3; i++) {
    try { await internal("ai_finish", args); return; } catch { /* idempotent */ }
  }
  console.error("AI settlement pending");
}
async function measure(body: ReadableStream<Uint8Array>, bill: Bill, inTime: InTime) {
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = "", result = "interrupted", reply;
  function consume(line: string) {
    if (!line.startsWith("data:") || !/response\.(completed|incomplete|failed)/.test(line)) return;
    try {
      const event = JSON.parse(line.slice(5));
      if (["response.completed", "response.incomplete", "response.failed"].includes(event.type)) {
        result = event.type.slice(9); reply = event.response;
      }
    } catch { /* malformed frame, keep the hold if no usage follows */ }
  }
  try {
    for (;;) {
      const { value, done } = await inTime(reader.read());
      buf += dec.decode(value, { stream: !done });
      const lines = buf.split("\n"); buf = lines.pop() ?? "";
      for (const line of lines) consume(line);
      if (done) { consume(buf); break; }
    }
  } catch { reader.cancel().catch(() => {}); /* cut off: the amount set aside is counted */ }
  await settle(bill, result, reply);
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
  // Authenticate the end user first. Browser fields never choose an account, price or cap.
  const start = await fetch(base + "/rest/v1/rpc/me", { method: "POST",
    headers: { apikey: req.headers.get("apikey") || "", Authorization: who, "Content-Type": "application/json" },
    body: "{}" }).catch(() => null);
  if (!start) return say(503, "busy");
  if (!start.ok) return start.status === 401 || /signed_out/.test(await start.text()) ? say(401, "signed_out") : say(403, "denied");
  const me = await start.json();
  if (!me.id || me.role !== "student") return say(403, "denied");
  // Aborting does not always reach an answer that has started to arrive, so both readers also watch the clock.
  const stop = new AbortController();
  let ring = () => {};
  const late = new Promise<never>((_, no) => { ring = () => no(new Error("too_slow")); });
  late.catch(() => {});
  const inTime: InTime = (p) => Promise.race([p, late]);
  const timer = setTimeout(() => { ring(); stop.abort(); }, limit);
  const post = (path: string, data: object) => fetch(upstream + path, { method: "POST", signal: stop.signal,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(data) });
  const denied = (reason: string) => reason === "denied" ? say(403, reason) :
    ["busy", "changed"].includes(reason) ? say(429, "busy") : say(402, reason);
  let bill: Bill | null = null, streaming = false;
  try {
    for (const fallback of [false, true]) {
      const input = roughly(good, raw.schema);
      const route = await internal("ai_plan", { p_member: me.id, p_kind: raw.name, p_deep: raw.effort === "xhigh", p_fallback: fallback, p_input: input });
      if (route.error) return denied(route.error);
      if (!route.ticket) return say(503, "busy");
      bill = { ticket: route.ticket, input, request: null };
      const payload = { model: route.model, reasoning: { effort: route.effort },
        input: [{ role: "user", content: good }], text: { format: { type: "json_schema", name: raw.name, strict: true, schema: raw.schema } } };
      const res = await post("responses", { ...payload, store: false, stream: true, service_tier: "default", max_output_tokens: 48000 });
      bill.request = res.headers.get("x-request-id");
      if (!res.ok) {
        // Nothing was written, so nothing is charged.
        await settle(bill, "rejected"); bill = null;
        const err = (await res.json().catch(() => ({}))).error ?? {}, note = String(err.code ?? err.type ?? "") + " " + String(err.message ?? "");
        if (route.fallback && /model_not_found|does not have access to model|model .* does not exist/i.test(note)) continue;
        if (/quota|billing|insufficient|credits?|spending.limit|budget/i.test(note)) return say(402, "all");
        if (res.status === 400 && /detail/i.test(note)) return say(400, "detail");
        return res.status === 429 ? say(429, "busy") : say(502, "ai");
      }
      if (!res.body || !bill) throw Error("no stream");
      const [out, count] = res.body.tee();
      const job = measure(count, bill, inTime).finally(() => clearTimeout(timer));
      streaming = true;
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
    }
    return say(502, "ai");
  } catch {
    if (bill && !streaming) await settle(bill, "interrupted");
    return stop.signal.aborted ? say(504, "too_slow") : say(503, "busy");
  } finally {
    if (!streaming) clearTimeout(timer);
  }
});
