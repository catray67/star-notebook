// Accounts: join with an invitation, reset a password with the recovery code,
// ask for a new recovery code, or leave. Also takes a problem report from someone
// who cannot sign in.
// Names are nicknames. No email address or phone number is asked for or stored.
const env = (k: string) => Deno.env.get(k) ?? "";
const base = env("SUPABASE_URL");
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
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), (x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (t: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const fold = (v: unknown) => String(v ?? "").normalize("NFKC").trim();
const mail = async (norm: string) => (await sha("star:" + norm)).slice(0, 40) + "@star-notebook.invalid";
const letters = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function freshCode() {
  let out = "";
  while (out.length < 16) for (const n of crypto.getRandomValues(new Uint8Array(32))) if (n < 248 && out.length < 16) out += letters[n % 31];
  return out;
}
const tidy = (v: unknown) => fold(v).toUpperCase().replace(/[^0-9A-Z]/g, "");
async function rpc(name: string, args: unknown) {
  const r = await fetch(base + "/rest/v1/rpc/" + name, { method: "POST", headers: own, body: JSON.stringify(args) });
  if (!r.ok) throw Error("rpc " + name + " " + r.status + " " + (await r.text()).slice(0, 200));
  return await r.json().catch(() => null);
}
const auth = (path: string, method: string, body?: unknown) => fetch(base + "/auth/v1/" + path, { method, headers: own, body: body ? JSON.stringify(body) : undefined });
const goodPass = (p: unknown): p is string => typeof p === "string" && p.trim().length >= 8 && new TextEncoder().encode(p).length <= 72;

async function handle(req: Request): Promise<[number, unknown]> {
  const text = await req.text();
  if (text.length > 4000) return [400, { error: "bad" }];
  const b = JSON.parse(text);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  const name = fold(b.name), norm = name.toLowerCase();

  if (b.do === "join") {
    if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(name) || !["student", "parent"].includes(b.role) || !goodPass(b.pass) || b.consent?.ok !== true) return [400, { error: "bad" }];
    if (!await rpc("account_gate", { what: "join:" + ip, most: 20, minutes: 60 })) return [429, { error: "slow" }];
    const code = tidy(b.invite), free = await rpc("account_free", { p_norm: norm, p_code: code });
    if (free !== "ok") return [409, { error: free }];
    const made = await auth("admin/users", "POST", { email: await mail(norm), password: b.pass, email_confirm: true });
    if (!made.ok) {
      const t = await made.text();
      if (made.status === 422 && /exist|registered/i.test(t)) return [409, { error: "name" }];
      if (/weak|password/i.test(t)) return [400, { error: "weak" }];
      throw Error("create " + made.status + " " + t.slice(0, 200));
    }
    const id = (await made.json()).id, recovery = freshCode();
    let done = "";
    try {
      done = await rpc("account_create", { p_id: id, p_name: name, p_norm: norm, p_role: b.role, p_code: code, p_hash: await sha("rec:" + norm + ":" + recovery),
        p_consent: { v: String(b.consent.v ?? "").slice(0, 20), who: b.consent.who === "adult" ? "adult" : "guardian", at: new Date().toISOString() } });
    } finally { if (done !== "ok") await auth("admin/users/" + id, "DELETE"); }
    return done === "ok" ? [200, { ok: true, recovery }] : [409, { error: done }];
  }

  if (b.do === "report") {
    if (!await rpc("account_gate", { what: "report:" + ip, most: 10, minutes: 60 })) return [429, { error: "slow" }];
    const text = (v: unknown, n: number) => String(v ?? "").slice(0, n);
    const body = { kind: b.kind === "error" ? "error" : "report", what: text(b.what, 300), note: text(b.note, 1000), place: text(b.place, 40), device: text(b.device, 120), version: text(b.version, 20) };
    if (!body.what.trim()) return [400, { error: "bad" }];
    return await rpc("report_guest", { body }) ? [200, { ok: true }] : [429, { error: "slow" }];
  }

  if (b.do === "recover") {
    if (!goodPass(b.pass)) return [400, { error: "bad" }];
    if (!await rpc("account_gate", { what: "rec:" + ip, most: 20, minutes: 60 }) || !await rpc("account_gate", { what: "rec:" + norm, most: 8, minutes: 60 })) return [429, { error: "slow" }];
    const next = freshCode(), was = await sha("rec:" + norm + ":" + tidy(b.recovery)), now = await sha("rec:" + norm + ":" + next);
    const id = await rpc("account_recover", { p_norm: norm, p_hash: was, p_new: now });
    if (!id) return [403, { error: "recovery" }];
    const r = await auth("admin/users/" + id, "PUT", { password: b.pass });
    if (!r.ok) {
      const t = await r.text();
      await rpc("account_recover", { p_norm: norm, p_hash: now, p_new: was });
      if (/weak|password/i.test(t)) return [400, { error: "weak" }];
      throw Error("password " + r.status + " " + t.slice(0, 200));
    }
    return [200, { ok: true, recovery: next }];
  }

  if (b.do === "leave" || b.do === "recode") {
    // Both need the password again, not only an open page.
    if (!await rpc("account_gate", { what: "leave:" + norm, most: 8, minutes: 60 })) return [429, { error: "slow" }];
    const r = await fetch(base + "/auth/v1/token?grant_type=password", { method: "POST", headers: own, body: JSON.stringify({ email: await mail(norm), password: String(b.pass ?? "") }) });
    if (!r.ok) return [403, { error: "password" }];
    const { user: { id }, access_token } = await r.json();
    if (b.do === "recode") {
      const next = freshCode();
      await rpc("account_recode", { p_id: id, p_new: await sha("rec:" + norm + ":" + next) });
      await fetch(base + "/auth/v1/logout?scope=local", { method: "POST", headers: { ...own, Authorization: "Bearer " + access_token } }).catch(() => {});
      return [200, { ok: true, recovery: next }];
    }
    for (;;) {
      const names: string[] = (await rpc("account_photos", { p_id: id })).slice(0, 500);
      if (!names.length) break;
      const d = await fetch(base + "/storage/v1/object/photos", { method: "DELETE", headers: own, body: JSON.stringify({ prefixes: names }) });
      if (!d.ok) throw Error("photos " + d.status);
    }
    const gone = await auth("admin/users/" + id, "DELETE");
    if (!gone.ok) throw Error("delete " + gone.status);
    return [200, { ok: true }];
  }
  return [400, { error: "bad" }];
}

Deno.serve(async (req) => {
  const head = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
  let status = 500, out: unknown = { error: "server" };
  try { if (req.method === "POST") [status, out] = await handle(req); else [status, out] = [405, { error: "bad" }]; }
  catch (e) { if (e instanceof SyntaxError) [status, out] = [400, { error: "bad" }]; else console.error((e as Error).message); }
  return new Response(JSON.stringify(out), { status, headers: { ...head, "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
