/* FLOW — Upgrade: Plus / Pro / Elite plans, paid once in SOL (no auto-renew). */
(function () {
  const F = FLOW;
  F.layout("upgrade");
  const root = F.$("#upgrade");

  const DURS = [
    { m: 1, label: "1 month", save: 0 },
    { m: 3, label: "3 months", save: 10 },
    { m: 6, label: "6 months", save: 17 },
    { m: 12, label: "12 months", save: 25 },
  ];
  const PLANS = [
    { id: "plus", name: "Plus", color: "#8cb4ff", prices: { 1: 4.99, 3: 13.49, 6: 24.99, 12: 44.99 },
      feats: ["Plus badge next to your name", "Blue name in chat, comments and leaderboards", "5 extra team emblems", "Custom profile banner colour", "+10% XP on everything", "Clips without the FLOW footer"] },
    { id: "pro", name: "Pro", color: "#4d8dff", popular: true, prices: { 1: 9.99, 3: 26.99, 6: 49.99, 12: 89.99 },
      feats: ["Everything in Plus", "Animated Pro badge", "Pick your own name colour", "Animated profile frame", "All team emblems + Pro emblems", "Custom clip themes", "+25% XP on everything", "Pin a post to your profile", "Image uploads in posts and chat"] },
    { id: "elite", name: "Elite", color: "#f5b23c", prices: { 1: 19.99, 3: 53.99, 6: 99.99, 12: 179.99 },
      feats: ["Everything in Pro", "Gold Elite badge with your own text", "Gradient name colour", "Animated profile backgrounds", "+50% XP on everything", "Elite captain banner for your team", "On the Supporters wall", "Priority support"] },
  ];
  const S = { m: +F.store.get("upg_m", 12) || 12, sol: 0 };
  if (!DURS.some((d) => d.m === S.m)) S.m = 12;

  const spark = (c, s = 12) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="${c}" aria-hidden="true"><path d="M12 3c.6 4.2 2.2 6.4 6.5 7-4.3.6-5.9 2.8-6.5 7-.6-4.2-2.2-6.4-6.5-7 4.3-.6 5.9-2.8 6.5-7z"/></svg>`;
  const check = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const wallet = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M16 12.5h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5 6l10-3v3" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  const badge = (p, small) => `<span class="upg-badge${small ? " sm" : ""}" style="--c:${p.color}">${spark(p.color, small ? 10 : 12)}${p.name.toUpperCase()}</span>`;
  const money = (v) => "$" + v.toFixed(2);

  function render() {
    const me = F.auth?.profile;
    root.innerHTML = `
      <div class="upg-head">
        <div><h1>Upgrade</h1><p class="muted">Badges, name colours and profile frames that show up everywhere on ${F.esc(F.cfg.siteName)}. Paid once in SOL from your wallet. No auto-renew, nothing to cancel.</p></div>
        <div class="upg-cur"><span class="muted">Your plan</span>${(() => { const pl = me && F.planOf(me.wallet); return pl ? `${F.planBadge(me.wallet)}<span class="muted">until ${new Date(pl.until).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</span>` : '<b class="mono">Free</b>'; })()}</div>
      </div>
      <div class="upg-dur" role="tablist" aria-label="Plan length">${DURS.map((d) => `<button role="tab" data-m="${d.m}" class="${d.m === S.m ? "active" : ""}" aria-selected="${d.m === S.m}">${d.label}${d.save ? `<span class="mono up">−${d.save}%</span>` : ""}</button>`).join("")}</div>
      <div class="upg-plans">${PLANS.map((p) => {
        const total = p.prices[S.m], per = total / S.m, sol = S.sol ? total / S.sol : null;
        return `<div class="upg-plan ${p.popular ? "pop" : ""} ${p.id}">
          <div class="upg-name"><h2>${p.name}</h2>${badge(p)}${p.popular ? '<span class="upg-pop">Most popular</span>' : ""}</div>
          <div class="upg-price"><b class="mono">${money(per)}</b><span class="muted">/ month</span></div>
          <div class="upg-sub">${S.m === 1 ? "Billed once for 1 month" : `${money(total)} billed once for ${S.m} months`}</div>
          <div class="upg-sol mono muted">${sol ? `≈ ${sol.toFixed(sol < 1 ? 3 : 2)} SOL at today's price` : "&nbsp;"}</div>
          ${(() => { const pl = me && F.planOf(me.wallet); return pl?.plan === p.id ? `<button class="btn btn-ghost upg-buy" disabled>${spark(p.color, 14)}Your current plan</button>` : `<button class="btn ${p.popular ? "btn-primary" : "btn-ghost"} upg-buy" data-buy="${p.id}">${wallet}Upgrade to ${p.name}</button>`; })()}
          <ul class="upg-feats">${p.feats.map((f) => `<li class="${f.startsWith("Everything in") ? "all" : ""}">${check}<span>${F.esc(f)}</span></li>`).join("")}</ul>
        </div>`;
      }).join("")}</div>
      <div class="upg-notes">
        <div><b>Pay with Phantom</b><p class="muted">One transfer from your wallet. Your plan switches on within seconds.</p></div>
        <div><b>Checked on-chain</b><p class="muted">Every payment is verified on Solana before your perks unlock.</p></div>
        <div><b>No auto-renew</b><p class="muted">We remind you 3 days before it ends. Renewing early adds time on top.</p></div>
      </div>
      <div class="upg-preview">
        <div class="upg-ph">How you'll look in chat</div>
        ${[
          [me ? F.esc(me.name || F.short(me.wallet)) : "Free member", "var(--text)", null, "anyone else in on this one?"],
          ["Plus member", PLANS[0].color, PLANS[0], "just aped 0.5, lets go"],
          ["Pro member", "#c084fc", PLANS[1], "chart looking clean on the 5m"],
          ["Elite member", null, PLANS[2], "gm trenches, sending it"],
        ].map(([n, c, p, t]) => `<div class="upg-msg"><span class="upg-av" style="background:${p ? p.color : "#66718a"}33"></span><div><div class="upg-mn"><b class="${p?.id === "elite" ? "upg-grad" : ""}" ${c ? `style="color:${c}"` : ""}>${n}</b>${p ? badge(p, true) : ""}</div><div class="muted">${t}</div></div></div>`).join("")}
      </div>
      <div class="upg-faq">
        <h3>Questions</h3>
        ${[
          ["Does it renew by itself?", "No. You pay once for the time you pick. When it runs out you go back to Free and keep your profile, XP and the badges you earned."],
          ["Can I switch plans?", "Yes. Upgrading adds the new plan straight away and the time you had left is counted towards it."],
          ["Does a plan help my trades?", "No. Plans are only looks and extras. Everyone trades with the same prices, fees and tools."],
        ].map(([q, a]) => `<details><summary>${q}</summary><p class="muted">${a}</p></details>`).join("")}
      </div>`;
    F.$(".upg-dur", root).onclick = (e) => { const b = e.target.closest("[data-m]"); if (!b) return; S.m = +b.dataset.m; F.store.set("upg_m", S.m); render(); };
    F.$$("[data-buy]", root).forEach((b) => (b.onclick = () => buy(PLANS.find((p) => p.id === b.dataset.buy))));
  }

  /* ---------- checkout: one SOL transfer from the member's own wallet, checked on Solana by the server ---------- */
  const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
  const PENDING = "upg_pending";
  const invoke = async (body) => {
    const { data, error } = await F.sb.functions.invoke("plan-pay", { body });
    if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch {} throw new Error(msg); }
    if (data?.error) throw new Error(data.error);
    return data;
  };
  async function verify(order_id, signature, tries = 6) {
    for (let i = 0; i < tries; i++) {
      try { return await invoke({ action: "verify", order_id, signature }); }
      catch (e) { if (!/not found on Solana|try again/i.test(e.message) || i === tries - 1) throw e; await new Promise((r) => setTimeout(r, 4000)); }
    }
  }
  async function done(r) {
    try { localStorage.removeItem(PENDING); } catch {}
    await F.loadPlans?.();
    const i = F.PLAN_INFO[r.plan];
    F.toast(`Welcome to ${F.cfg.siteName} ${i.name}`, `Your plan is active until ${new Date(r.until).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}. Pick your look in Customize on your profile.`);
    document.querySelector(".upg-pay-bg")?.remove();
    render();
  }
  async function buy(p) {
    const me = F.auth?.profile;
    if (!me) { F.toast("Sign in first", "Connect your wallet to upgrade.", "warn"); return F.auth?.signIn?.(); }
    const m = F.h(`<div class="modal-bg upg-pay-bg"><div class="modal upg-pay">
      <div class="sup-head"><h3>${spark(p.color, 16)} ${p.name} · ${S.m} ${S.m === 1 ? "month" : "months"}</h3><button class="icon-btn" data-x aria-label="Close">${F.icons.close}</button></div>
      <div class="upg-pay-body"><div class="skeleton" style="height:120px"></div></div></div></div>`);
    let closed = false;
    m.onclick = (e) => { if ((e.target === m || e.target.closest("[data-x]")) && !m.dataset.busy) { closed = true; m.remove(); } };
    document.body.appendChild(m);
    const body = F.$(".upg-pay-body", m);
    let order;
    try { order = await invoke({ action: "quote", plan: p.id, months: S.m }); }
    catch (e) { body.innerHTML = `<p class="upg-pay-err">${F.esc(e.message)}</p>`; return; }
    if (closed) return;
    const pl = F.planOf(me.wallet);
    const note = pl && pl.plan === p.id ? `Adds ${S.m} ${S.m === 1 ? "month" : "months"} on top of your current ${p.name} plan.`
      : pl ? `Your ${F.PLAN_INFO[pl.plan].name} time left is converted into ${p.name} time.` : `Starts right away. No auto-renew.`;
    body.innerHTML = `
      <div class="upg-pay-sum">
        <div class="upg-pay-row"><span>Price</span><b class="mono">$${order.usd.toFixed(2)}</b></div>
        <div class="upg-pay-row big"><span>You pay</span><b class="mono">${order.sol.toFixed(order.sol < 1 ? 4 : 3)} SOL</b></div>
        <div class="upg-pay-row"><span>To</span><a class="mono" href="https://solscan.io/account/${F.esc(order.pay_to)}" target="_blank" rel="noopener">${F.short(order.pay_to, 5)} (FLOW)</a></div>
      </div>
      <p class="muted upg-pay-note">${note} The SOL price is locked for 10 minutes. Plus a tiny Solana network fee.</p>
      <button class="btn btn-primary upg-pay-go">${wallet}Pay ${order.sol.toFixed(order.sol < 1 ? 4 : 3)} SOL with ${F.wallet.connected ? (F.wallet.id === "phantom" ? "Phantom" : "your wallet") : "your wallet"}</button>
      <p class="muted upg-pay-status" aria-live="polite"></p>`;
    const go = F.$(".upg-pay-go", body), status = F.$(".upg-pay-status", body);
    go.onclick = async () => {
      m.dataset.busy = "1"; go.disabled = true;
      try {
        if (!F.wallet.connected) { await F.wallet.connect(F.store.get("wallet", "phantom") || "phantom"); }
        if (!F.wallet.connected) throw new Error("Connect your wallet first");
        if (F.wallet.pubkey !== me.wallet) throw new Error(`Switch your wallet to ${F.short(me.wallet, 4)}, the one you signed in with`);
        if (!window.solanaWeb3) await F.loadWeb3();
        const W = window.solanaWeb3, from = new W.PublicKey(me.wallet);
        const bal = await F.rpc("getBalance", [me.wallet]).catch(() => null);
        if (bal && bal.value < order.lamports + 10000) throw new Error(`Not enough SOL: you need ${(order.sol + 0.00001).toFixed(4)} SOL`);
        status.textContent = "Approve the payment in your wallet…";
        const { value } = await F.rpc("getLatestBlockhash", [{ commitment: "confirmed" }]);
        const ixs = [
          W.SystemProgram.transfer({ fromPubkey: from, toPubkey: new W.PublicKey(order.pay_to), lamports: order.lamports }),
          new W.TransactionInstruction({ programId: new W.PublicKey(MEMO_PROGRAM), keys: [], data: new TextEncoder().encode(order.memo) }),
        ];
        const tx = new W.VersionedTransaction(new W.TransactionMessage({ payerKey: from, recentBlockhash: value.blockhash, instructions: ixs }).compileToV0Message());
        const raw = tx.serialize(); let bin = ""; raw.forEach((x) => (bin += String.fromCharCode(x)));
        const sig = await F.wallet.sendBase64Tx(btoa(bin));
        try { localStorage.setItem(PENDING, JSON.stringify({ order_id: order.id, sig, at: Date.now() })); } catch {}
        status.textContent = "Payment sent. Checking it on Solana…";
        const c = await F.wallet.confirm(sig, 90000);
        if (c && c.ok === false) throw new Error("The payment failed on Solana. Nothing was charged.");
        const r = await verify(order.id, sig);
        await done(r);
      } catch (e) {
        delete m.dataset.busy; go.disabled = false;
        const msg = /reject/i.test(e.message) ? "Payment cancelled in your wallet. Nothing was charged." : e.message;
        status.innerHTML = `<span class="upg-pay-err">${F.esc(msg)}</span>`;
      }
    };
  }
  // A payment that was sent but not checked yet (page closed, connection lost) is finished on the next visit.
  (async () => {
    let p = null; try { p = JSON.parse(localStorage.getItem(PENDING) || "null"); } catch {}
    if (!p || Date.now() - p.at > 7 * 864e5) return;
    const wait = () => new Promise((r) => (F.auth?.profile ? r() : document.addEventListener("flow:auth", r, { once: true })));
    await wait();
    try { await done(await verify(p.order_id, p.sig, 3)); } catch (e) { if (/already|not for this order|failed|older/i.test(e.message)) try { localStorage.removeItem(PENDING); } catch {} }
  })();

  render();
  F.solUsd?.().then((v) => { if (v > 0) { S.sol = v; render(); } }).catch(() => {});
  document.addEventListener("flow:auth", render);
  document.addEventListener("flow:plans", render);
})();
