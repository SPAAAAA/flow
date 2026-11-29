// FLOW plan-pay: checkout for Plus / Pro / Elite, paid once in SOL.
//  action "quote":  member picks plan + months -> server prices it in SOL (server-side SOL price) and stores an order.
//  action "verify": member sends the transaction signature -> server reads it from Solana and only then
//                   grants the plan: paid by the member's own wallet, right amount to the FLOW wallet,
//                   right order memo, never used before.
import { createClient } from "npm:@supabase/supabase-js@2";

const RPC = Deno.env.get("SOLANA_RPC") ?? "https://solana-rpc.publicnode.com";
const PAY_TO = Deno.env.get("PLAN_PAY_WALLET") ?? "5ZfqZdmid5jMVixfTZULPNvzRKtxxfCXYW6Xn8E6yDn7";
const PRICES: Record<string, Record<number, number>> = {
  plus: { 1: 4.99, 3: 13.49, 6: 24.99, 12: 44.99 },
  pro: { 1: 9.99, 3: 26.99, 6: 49.99, 12: 89.99 },
  elite: { 1: 19.99, 3: 53.99, 6: 99.99, 12: 179.99 },
};
const RANK: Record<string, number> = { plus: 1, pro: 2, elite: 3 };
const NAME: Record<string, string> = { plus: "Plus", pro: "Pro", elite: "Elite" };
const SOL = "So11111111111111111111111111111111111111112";
const B58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function serviceKey(): string {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (k) return k;
  try { const j = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return j.default || (Object.values(j)[0] as string) || ""; } catch { return ""; }
}
const memoFor = (id: string) => "FLOW-" + id.replace(/-/g, "").slice(0, 16);
const addMonths = (d: Date, m: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + m); return x; };

async function solUsd(): Promise<number> {
  const tries = [
    async () => +(await (await fetch(`https://lite-api.jup.ag/price/v3?ids=${SOL}`)).json())?.[SOL]?.usdPrice,
    async () => +(await (await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd")).json())?.solana?.usd,
  ];
  for (const t of tries) { try { const v = await t(); if (v > 1 && v < 100000) return v; } catch (_) { /* next */ } }
  throw new Error("SOL price unavailable, try again in a minute");
}
async function getTx(sig: string) {
  for (let i = 0; i < 10; i++) {
    try {
      const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] }) });
      const j = await r.json();
      if (j.result) return j.result;
    } catch (_) { /* retry */ }
    await sleep(2500);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const body = await req.json();
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Sign in first" }, 401);
    const { data: prof } = await admin.from("profiles").select("id,wallet,banned").eq("id", u.user.id).single();
    if (!prof?.wallet) return json({ error: "No wallet on this account" }, 400);
    if (prof.banned) return json({ error: "Your account is suspended" }, 403);
    const { data: mem } = await admin.from("memberships").select("plan,until").eq("user_id", prof.id).maybeSingle();
    const active = mem && Date.parse(mem.until) > Date.now() ? mem : null;

    if (body.action === "quote") {
      const plan = String(body.plan || ""), months = Number(body.months);
      if (!PRICES[plan] || !PRICES[plan][months]) return json({ error: "Pick a plan and length" }, 400);
      if (active && RANK[active.plan] > RANK[plan]) return json({ error: `You already have ${NAME[active.plan]} until ${new Date(active.until).toISOString().slice(0, 10)}` }, 400);
      const since = new Date(Date.now() - 3600e3).toISOString();
      const { count } = await admin.from("plan_orders").select("id", { count: "exact", head: true }).eq("user_id", prof.id).gte("created_at", since);
      if ((count || 0) >= 15) return json({ error: "Too many checkouts, try again in an hour" }, 429);
      const usd = PRICES[plan][months], price = await solUsd();
      const lamports = Math.ceil((usd / price) * 1e9);
      const { data: order, error } = await admin.from("plan_orders").insert({ user_id: prof.id, plan, months, usd, sol_usd: price, lamports, pay_to: PAY_TO }).select("id,plan,months,usd,lamports,pay_to,expires_at").single();
      if (error) throw error;
      return json({ ...order, sol: lamports / 1e9, memo: memoFor(order.id) });
    }

    if (body.action === "verify") {
      const { order_id, signature } = body;
      if (typeof order_id !== "string" || !UUID.test(order_id)) return json({ error: "Bad order" }, 400);
      if (typeof signature !== "string" || !B58.test(signature) || signature.length < 64 || signature.length > 90) return json({ error: "Bad signature" }, 400);
      const { data: order } = await admin.from("plan_orders").select("*").eq("id", order_id).eq("user_id", prof.id).maybeSingle();
      if (!order) return json({ error: "Order not found" }, 404);
      if (order.status === "paid") {
        if (order.signature === signature) return json({ ok: true, plan: order.plan, until: order.until, duplicate: true });
        return json({ error: "This order is already paid" }, 400);
      }
      const { data: used } = await admin.from("plan_orders").select("id").eq("signature", signature).maybeSingle();
      if (used) return json({ error: "This payment was already used" }, 400);

      const tx = await getTx(signature);
      if (!tx) return json({ error: "Payment not found on Solana yet, try again in a moment" }, 404);
      if (tx.meta?.err) return json({ error: "That transaction failed on Solana" }, 400);
      if ((tx.blockTime || 0) * 1000 < Date.parse(order.created_at) - 120000) return json({ error: "That payment is older than this order" }, 400);
      const keys = tx.transaction.message.accountKeys.map((k: any) => (typeof k === "string" ? k : k.pubkey));
      if (keys[0] !== prof.wallet) return json({ error: "Payment must come from your own FLOW wallet" }, 400);
      const ixs: any[] = tx.transaction.message.instructions || [];
      const paid = ixs.filter((ix) => ix.program === "system" && ix.parsed?.type === "transfer" && ix.parsed.info?.source === prof.wallet && ix.parsed.info?.destination === order.pay_to)
        .reduce((s, ix) => s + Number(ix.parsed.info.lamports || 0), 0);
      if (paid < Number(order.lamports)) return json({ error: "The amount paid is lower than the price" }, 400);
      const memo = memoFor(order.id);
      const hasMemo = ixs.some((ix) => (ix.program === "spl-memo" || ix.programId?.startsWith("Memo")) && String(ix.parsed ?? "").includes(memo));
      if (!hasMemo) return json({ error: "This payment is not for this order" }, 400);

      // grant: same plan adds time on top; upgrading converts the time left into the new plan
      const now = new Date();
      let start = now;
      if (active && active.plan === order.plan) start = new Date(active.until);
      let until = addMonths(start, order.months);
      if (active && active.plan !== order.plan && RANK[active.plan] < RANK[order.plan]) {
        const leftMs = Date.parse(active.until) - now.getTime();
        const credit = leftMs * (PRICES[active.plan][1] / PRICES[order.plan][1]);
        until = new Date(until.getTime() + Math.max(0, credit));
      }
      const { error: upd } = await admin.from("plan_orders").update({ status: "paid", signature, paid_at: now.toISOString(), until: until.toISOString() }).eq("id", order.id).eq("status", "pending");
      if (upd) return json({ error: "This payment was already used" }, 400);
      const { error: me } = await admin.from("memberships").upsert({ user_id: prof.id, plan: order.plan, until: until.toISOString(), source: "payment", granted_by: null, updated_at: now.toISOString() });
      if (me) throw me;
      return json({ ok: true, plan: order.plan, until: until.toISOString() });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
