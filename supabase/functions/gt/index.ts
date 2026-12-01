// FLOW gt: backup route for chart candles and trades when a visitor's own GeckoTerminal limit is used up.
// Only Solana pool candles/trades are passed through (no open proxy). Answers are cached for a few seconds
// so many visitors on the same coin share one request.
const GT = "https://api.geckoterminal.com/api/v2";
const OK = /^\/networks\/solana\/pools\/[1-9A-HJ-NP-Za-km-z]{32,44}\/(ohlcv\/(minute|hour|day)|trades)$/;
const ORIGINS = ["https://flow-solana.nl", "https://www.flow-solana.nl", "https://spaaaaa.github.io"];
const cache = new Map<string, { t: number; body: string; status: number }>();
const cors = (o: string | null) => ({
  "Access-Control-Allow-Origin": o && ORIGINS.includes(o) ? o : ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "GET") return new Response("GET only", { status: 405, headers: cors(origin) });
  const u = new URL(req.url);
  const path = u.searchParams.get("p") || "";
  if (!OK.test(path)) return new Response(JSON.stringify({ error: "not allowed" }), { status: 400, headers: { ...cors(origin), "content-type": "application/json" } });
  const q = new URLSearchParams();
  for (const k of ["aggregate", "limit", "currency", "before_timestamp"]) { const v = u.searchParams.get(k); if (v && /^[0-9a-z]{1,12}$/.test(v)) q.set(k, v); }
  const key = path + "?" + q.toString();
  const ttl = path.endsWith("trades") ? 5000 : 8000;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return new Response(hit.body, { status: hit.status, headers: { ...cors(origin), "content-type": "application/json", "x-cache": "hit" } });
  let status = 502, body = JSON.stringify({ error: "chart source unavailable" });
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(GT + key, { headers: { Accept: "application/json;version=20230302" } });
      status = r.status; body = await r.text();
      if (r.status !== 429) break;
    } catch (_) { /* retry */ }
    await new Promise((s) => setTimeout(s, 800));
  }
  if (status === 200) {
    cache.set(key, { t: Date.now(), body, status });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return new Response(body, { status, headers: { ...cors(origin), "content-type": "application/json", "x-cache": "miss" } });
});
