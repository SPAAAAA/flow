/* FLOW extras 3: paper trading (100 practice SOL), live trade feed, chart clips. */
(function () {
  const F = window.FLOW;
  if (!F) return;
  const me = () => F.auth?.profile;
  const err = (e) => F.toast("Couldn't do that", F.esc(e?.message || String(e)), "warn");
  const PROF = "user:profiles(id,wallet,name,avatar_url)";
  const solTxt = (v, d = 3) => (v == null || isNaN(v) ? "—" : `${(+v).toFixed(Math.abs(v) < 1 ? Math.min(4, d + 1) : d)} SOL`);

  /* =====================================================================
     PAPER TRADING
     ===================================================================== */
  F.paper = {
    me: async () => { const { data, error } = await F.sb.rpc("paper_me", {}); if (error) throw error; return data; },
    trade: async (mint, side, amt) => { const { data, error } = await F.sb.rpc("paper_trade", { m: mint, side, amt }); if (error) throw error; document.dispatchEvent(new CustomEvent("flow:paper", { detail: data })); return data; },
    reset: async () => { const { error } = await F.sb.rpc("paper_reset"); if (error) throw error; document.dispatchEvent(new CustomEvent("flow:paper")); },
  };

  // practice panel on the coin page
  F.mountPaper = (el, getCoin) => {
    if (!el || !F.auth?.enabled) return;
    const S = { side: "buy", acc: null, busy: false };
    const pos = () => (S.acc?.positions || []).find((p) => p.mint === getCoin()?.mint);
    const draw = () => {
      const c = getCoin() || {}, p = pos();
      if (!me()) {
        el.innerHTML = `<h3>${F.ic("sparkle")} Paper trading</h3><p class="muted" style="margin:0 0 10px;font-size:13px">Practise with 100 free paper SOL at live prices. No wallet funds, no risk.</p><button class="btn btn-ghost" style="width:100%" id="pp-in">Sign in to start</button>`;
        F.$("#pp-in", el).onclick = () => F.auth.signIn();
        return;
      }
      const bal = S.acc ? +S.acc.balance : null;
      const held = p ? +p.held : 0, val = held * (c.priceUsd || 0);
      const avgCost = p && p.buy_tokens > 0 ? p.buy_sol / p.buy_tokens : 0;
      const solUsd = F._solUsd || 0;
      const unreal = held > 0 && solUsd && c.priceUsd ? (c.priceUsd / solUsd) * held - avgCost * held : null;
      const realized = p && p.sell_tokens > 0 ? p.sell_sol - p.sell_tokens * avgCost : 0;
      const total = (unreal || 0) + realized, spent = p ? +p.buy_sol : 0, pct = spent ? (total / spent) * 100 : 0;
      el.innerHTML = `<h3>${F.ic("sparkle")} Paper trading <span class="pp-tag">practice</span></h3>
        <div class="trade-row"><span>Paper balance</span><b class="mono">${bal == null ? "…" : solTxt(bal, 3)}</b></div>
        <div class="bs pp-bs"><button class="buy ${S.side === "buy" ? "active" : ""}" data-side="buy">Buy</button><button class="sell ${S.side === "sell" ? "active" : ""}" data-side="sell">Sell</button></div>
        ${S.side === "buy"
          ? `<div class="field"><input id="pp-amt" inputmode="decimal" placeholder="0.00" autocomplete="off"><span class="unit">SOL</span></div><div class="quick">${[0.5, 1, 5, 10].map((v) => `<button data-v="${v}">${v} SOL</button>`).join("")}</div>`
          : `<div class="quick pp-sell">${[25, 50, 100].map((v) => `<button data-p="${v}">${v === 100 ? "Sell all" : v + "%"}</button>`).join("")}</div>`}
        ${S.side === "buy" ? `<button class="btn btn-buy" style="width:100%" id="pp-go">Paper buy $${F.esc(c.symbol || "")}</button>` : ""}
        ${p && (held > 0 || realized) ? `<div class="pp-pos">
          <div class="trade-row"><span>Paper holding</span><b class="mono">${F.num(held)} ${F.esc(c.symbol || "")}</b></div>
          <div class="trade-row"><span>Value</span><b class="mono">${F.usd(val)}</b></div>
          <div class="trade-row"><span>Profit / loss</span><b class="mono ${total >= 0 ? "up" : "down"}">${F.fmtSol(total)} (${F.fmtPct(pct)})</b></div>
          <button class="btn btn-ghost btn-sm" style="width:100%;margin-top:8px" id="pp-clip">${F.ic("rocket")} Make a clip of this trade</button></div>` : ""}
        <div class="pp-foot"><a href="leaderboard.html?tab=paper">Paper leaderboard</a><button class="linkish" id="pp-reset">Reset to 100 SOL</button></div>`;
      F.$$("[data-side]", el).forEach((b) => (b.onclick = () => { S.side = b.dataset.side; draw(); }));
      F.$$("[data-v]", el).forEach((b) => (b.onclick = () => { F.$("#pp-amt", el).value = b.dataset.v; }));
      const run = async (side, amt) => {
        if (S.busy) return; S.busy = true;
        try {
          const r = await F.paper.trade(c.mint, side, amt);
          F.toast(side === "buy" ? `Paper bought $${F.esc(r.symbol || c.symbol)}` : `Paper sold $${F.esc(r.symbol || c.symbol)}`, `${solTxt(r.sol)} at ${F.price(r.price_usd)}. Balance ${solTxt(r.balance)}`);
          await load();
        } catch (e) { err(e); } finally { S.busy = false; }
      };
      const go = F.$("#pp-go", el);
      if (go) go.onclick = () => { const v = parseFloat((F.$("#pp-amt", el).value || "").replace(",", ".")); if (!(v > 0)) return F.toast("Enter an amount", "", "warn"); run("buy", v); };
      F.$$("[data-p]", el).forEach((b) => (b.onclick = () => run("sell", +b.dataset.p / 100)));
      F.$("#pp-reset", el).onclick = async (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to reset"; return; } try { await F.paper.reset(); F.toast("Paper account reset", "You have 100 paper SOL again."); load(); } catch (e) { err(e); } };
      const clip = F.$("#pp-clip", el);
      if (clip) clip.onclick = () => F.makeClip({ coin: c, from: Date.parse(p.first_at), to: held > 0 ? Date.now() : Date.parse(p.last_at), pct, profitSol: total, label: "PAPER TRADE", user: F.shareUser && F.shareUser() });
    };
    const load = async () => { if (!me()) return draw(); try { S.acc = await F.paper.me(); } catch { S.acc = { balance: 100, positions: [] }; } try { F._solUsd = await F.solUsd(); } catch {} draw(); };
    draw(); load();
    document.addEventListener("flow:auth", load);
    return { refresh: load };
  };

  // paper leaderboard (used by leaderboard.js)
  F.renderPaperBoard = async (body, setSub) => {
    setSub && setSub("Best paper traders: realized profit from 100 practice SOL at live prices. Reset any time to start over.");
    body.innerHTML = `<div class="skeleton" style="height:300px"></div>`;
    if (!F.sb) { body.innerHTML = `<div class="empty-state"><b>Paper trading is offline</b>Try again in a minute.</div>`; return; }
    const { data, error } = await F.sb.rpc("paper_board", { lim: 50 });
    if (error) { body.innerHTML = `<div class="empty-state"><b>Couldn't load</b>${F.esc(error.message)}</div>`; return; }
    const rows = data || [];
    if (!rows.length) { body.innerHTML = `<div class="empty-state"><b>No paper traders yet</b>Open any coin and use the Paper trading box to practise with 100 free SOL.</div>`; return; }
    const ids = rows.map((r) => r.user_id);
    const { data: ps } = await F.sb.from("profiles").select("id,wallet,name,avatar_url").in("id", ids);
    const P = new Map((ps || []).map((p) => [p.id, p]));
    body.innerHTML = `<div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>Member</th><th class="num">Profit</th><th class="num">Paper balance</th><th class="num">Volume</th><th class="num">Trades</th><th class="num">Winning coins</th></tr></thead><tbody>
      ${rows.map((r, i) => { const p = P.get(r.user_id) || {}; return `<tr data-href="profile.html?a=${F.esc(p.wallet || "")}" style="cursor:pointer"><td class="rank-num">${F.medal ? F.medal(i) : i + 1}</td>
        <td><div class="coin-cell"><img src="${F.avatarOf(p)}" alt="" style="border-radius:50%"><span>${F.displayName(p)} ${F.founderBadge(p.wallet, true)}</span></div></td>
        <td class="num"><b class="${r.pnl >= 0 ? "up" : "down"}">${F.fmtSol(+r.pnl)}</b></td><td class="num">${solTxt(+r.balance, 2)}</td>
        <td class="num">${(+r.volume).toFixed(2)} SOL</td><td class="num">${r.trades}</td><td class="num">${r.wins}/${r.coins}</td></tr>`; }).join("")}
      </tbody></table></div><p class="note">Paper trades use real live prices from DEX Screener, checked by the server. Counts sold coins at the average buy price since each member's last reset.</p>`;
    body.onclick = (e) => { const tr = e.target.closest("tr[data-href]"); if (tr) location.href = tr.dataset.href; };
  };

  /* =====================================================================
     LIVE TRADE FEED (home page)
     ===================================================================== */
  F.mountFeed = (el) => {
    if (!el || !F.auth?.enabled || !F.sb) return;
    el.innerHTML = `<div class="feed-h"><span class="live-dot"></span><b>Live on ${F.esc(F.cfg.siteName)}</b><span class="muted">Trades by members, as they happen</span></div><div class="feed-row" id="feed-row"><div class="feed-empty">Waiting for the first trade…</div></div>`;
    const row = F.$("#feed-row", el);
    let items = [];
    const imgs = new Map();
    const item = (t, fresh) => {
      const p = t.user || {}, buy = t.side === "buy";
      const img = t.image || imgs.get(t.mint)?.image;
      return `<a class="feed-it ${fresh ? "fresh" : ""}" href="coin.html?c=${F.esc(t.mint)}">
        <img class="fa" src="${F.avatarOf(p)}" alt="">
        <span class="ft"><span class="fn">${F.displayName(p)}</span><span class="fd"><span class="${buy ? "up" : "down"}">${buy ? "bought" : "sold"}</span> <b class="mono">${solTxt(t.sol, 2)}</b> of</span></span>
        <span class="fc">${img ? `<img src="${F.img(img, t.mint)}" alt="">` : ""}<b>$${F.esc(t.symbol || "coin")}</b></span>
        ${t.paper ? '<span class="pp-tag">paper</span>' : ""}<span class="muted fdt">${F.ago(Date.parse(t.created_at))}</span></a>`;
    };
    const draw = (freshId) => { row.innerHTML = items.length ? items.slice(0, 8).map((t) => item(t, t.key === freshId)).join("") : `<div class="feed-empty">No trades yet. Buy a coin or try paper trading to show up here.</div>`; };
    const norm = (t, paper) => ({ key: (paper ? "p" : "r") + t.id, id: t.id, paper, mint: t.mint, symbol: t.symbol, image: t.image, side: t.side, sol: paper ? +t.sol : +t.sol_amount, created_at: t.created_at, user: t.user });
    const fillImages = async () => { const need = items.filter((t) => !t.image && !imgs.has(t.mint)).map((t) => t.mint); if (!need.length || !F.coinsByMint) return; const m = await F.coinsByMint(need); m.forEach((v, k) => imgs.set(k, v)); draw(); };
    (async () => {
      const [r1, r2] = await Promise.all([
        F.sb.from("trades").select(`id,mint,symbol,side,sol_amount,created_at,${PROF}`).eq("verified", true).order("created_at", { ascending: false }).limit(10),
        F.sb.from("paper_trades").select(`id,mint,symbol,image,side,sol,created_at,${PROF}`).order("created_at", { ascending: false }).limit(10),
      ]);
      items = [...(r1.data || []).map((t) => norm(t, false)), ...(r2.data || []).map((t) => norm(t, true))].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 12);
      draw(); fillImages();
    })();
    const add = async (t, paper) => {
      if (paper ? false : !t.verified) return;
      const { data: u } = await F.sb.from("profiles").select("id,wallet,name,avatar_url").eq("id", t.user_id).maybeSingle();
      const n = norm({ ...t, user: u || {} }, paper);
      if (items.some((x) => x.key === n.key)) return;
      items.unshift(n); items = items.slice(0, 12); draw(n.key); fillImages();
    };
    F.sb.channel("flow-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "trades" }, (pl) => add(pl.new, false))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "paper_trades" }, (pl) => add(pl.new, true))
      .subscribe();
    setInterval(() => draw(), 30000);
  };
  // mount on the home page right under "Most active right now"
  const tryFeed = () => { const hero = document.getElementById("hero"); if (!hero || document.getElementById("feed")) return false; const f = document.createElement("div"); f.className = "feed"; f.id = "feed"; hero.after(f); F.mountFeed(f); return true; };
  if (!tryFeed()) { let n = 0; const t = setInterval(() => { if (tryFeed() || ++n > 40) clearInterval(t); }, 250); }

  /* =====================================================================
     CLIPS: a short video of the chart from buy to sell with the result
     ===================================================================== */
  const loadImg = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const proxied = (u) => (u && /^https?:/.test(u) ? `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=256&h=256&fit=cover&output=png` : null);
  const safeImg = async (u) => (await loadImg(proxied(u))) || null;

  async function seriesFor(coin, from, to) {
    if (!coin?.pair || !F.gecko) return [];
    const d = Math.max(60, (to - from) / 1000);
    const [tf, agg] = d <= 6 * 3600 ? ["minute", 1] : d <= 3 * 86400 ? ["minute", 15] : d <= 40 * 86400 ? ["hour", 1] : ["day", 1];
    const step = { minute: 60, hour: 3600, day: 86400 }[tf] * agg;
    let c = [];
    try { c = await F.gecko.ohlcv(coin.pair, tf, agg, 1000); } catch {}
    let pts = c.filter((k) => k.time >= from / 1000 - step && k.time <= to / 1000 + step);
    if (pts.length < 8) pts = c.filter((k) => k.time <= to / 1000 + step).slice(-60);
    return pts.map((k) => ({ t: k.time, p: k.close }));
  }

  F.makeClip = async (o) => {
    const coin = o.coin || {};
    document.querySelector(".clip-bg")?.remove();
    const m = F.h(`<div class="modal-bg clip-bg"><div class="modal clip-modal">
      <div class="sup-head"><h3>${F.ic("rocket")} Your clip</h3><button class="icon-btn" data-x aria-label="Close">${F.icons.close}</button></div>
      <div class="clip-stage"><canvas width="720" height="1280"></canvas><div class="clip-load">Building your clip…</div></div>
      <div class="clip-actions"><button class="btn btn-ghost" id="clip-replay">Replay</button><button class="btn btn-primary" id="clip-save" disabled>Save video</button><button class="btn btn-ghost" id="clip-share" disabled>${F.icons.share}Share</button></div>
      <p class="muted" style="font-size:12px;margin:0">A 6 second vertical video for TikTok, Reels, X or Discord.</p></div></div>`);
    let stop = false;
    m.onclick = (e) => { if (e.target === m || e.target.closest("[data-x]")) { stop = true; m.remove(); } };
    document.body.appendChild(m);
    const cv = F.$("canvas", m), g = cv.getContext("2d");
    const [pts, cimg, uimg] = await Promise.all([seriesFor(coin, o.from || Date.now() - 864e5, o.to || Date.now()), safeImg(coin.image), safeImg(o.user?.avatar)]);
    try { await document.fonts.load("700 40px 'IBM Plex Sans'"); await document.fonts.load("600 40px 'IBM Plex Mono'"); } catch {}
    F.$(".clip-load", m).remove();
    const pct = o.pct != null ? o.pct : pts.length > 1 ? (pts[pts.length - 1].p / pts[0].p - 1) * 100 : 0;
    const up = pct >= 0, col = up ? "#2fd08a" : "#f2546b";
    const W = 720, H = 1280, D = 6000;
    const font = (w, s, mono) => `${w} ${s}px ${mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', system-ui, sans-serif"}`;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const frame = (ms) => {
      const t = Math.min(1, ms / D);
      g.fillStyle = "#0a0e17"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,.035)"; g.lineWidth = 1;
      for (let x = 0; x <= W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y <= H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      // brand
      g.fillStyle = "#4d8dff"; rr(48, 56, 44, 44, 9); g.fill();
      g.strokeStyle = "#fff"; g.lineWidth = 4; g.lineCap = "round";
      for (const [yy, a] of [[72, 1], [86, 0.6]]) { g.globalAlpha = a; g.beginPath(); g.moveTo(58, yy); g.bezierCurveTo(66, yy - 8, 74, yy - 8, 70, yy); g.bezierCurveTo(78, yy + 8, 84, yy + 8, 82, yy); g.stroke(); }
      g.globalAlpha = 1; g.fillStyle = "#e4e9f1"; g.font = font(700, 30); g.fillText("FLOW", 106, 90);
      g.fillStyle = "#66718a"; g.font = font(500, 22); g.textAlign = "right"; g.fillText(o.label || "MY TRADE", W - 48, 88); g.textAlign = "left";
      // coin
      const ci = ease(Math.min(1, ms / 600));
      g.globalAlpha = ci;
      if (cimg) { g.save(); rr(48, 150, 104, 104, 16); g.clip(); g.drawImage(cimg, 48, 150, 104, 104); g.restore(); } else { g.fillStyle = "#19212f"; rr(48, 150, 104, 104, 16); g.fill(); }
      g.fillStyle = "#e4e9f1"; g.font = font(700, 46); g.fillText(String(coin.name || coin.symbol || "Coin").slice(0, 18), 176, 196);
      g.fillStyle = "#9aa5b8"; g.font = font(500, 30, true); g.fillText("$" + String(coin.symbol || "").slice(0, 14), 176, 240);
      g.globalAlpha = 1;
      // big result counter
      const ct = ease(Math.max(0, Math.min(1, (ms - 700) / 3600)));
      const shown = pct * ct;
      g.fillStyle = col; g.font = font(700, 120, true);
      g.fillText(`${shown >= 0 ? "+" : "−"}${Math.abs(shown) >= 1000 ? Math.round(Math.abs(shown)).toLocaleString() : Math.abs(shown).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`, 48, 420);
      if (o.profitSol != null) { g.fillStyle = "#9aa5b8"; g.font = font(500, 34, true); g.globalAlpha = ct; g.fillText(F.fmtSol(o.profitSol * ct, 3), 52, 476); g.globalAlpha = 1; }
      // chart
      const cx = 48, cy = 540, cw = W - 96, ch = 470;
      g.strokeStyle = "#1c2535"; g.lineWidth = 2; rr(cx, cy, cw, ch, 10); g.stroke();
      if (pts.length > 1) {
        const ps = pts.map((q) => q.p), lo = Math.min(...ps), hi = Math.max(...ps), span = hi - lo || hi * 0.01 || 1;
        const X = (i) => cx + 24 + (i / (pts.length - 1)) * (cw - 48), Y = (p) => cy + 24 + (1 - (p - lo) / span) * (ch - 48);
        const prog = ease(Math.max(0, Math.min(1, (ms - 700) / 3600))), lastI = prog * (pts.length - 1);
        const path = () => { g.beginPath(); for (let i = 0; i <= Math.floor(lastI); i++) i ? g.lineTo(X(i), Y(pts[i].p)) : g.moveTo(X(i), Y(pts[i].p)); const fi = Math.floor(lastI), fr = lastI - fi; if (fi < pts.length - 1) g.lineTo(X(fi) + (X(fi + 1) - X(fi)) * fr, Y(pts[fi].p) + (Y(pts[fi + 1].p) - Y(pts[fi].p)) * fr); };
        path(); const ex = X(Math.min(lastI, pts.length - 1)); g.lineTo(ex, cy + ch - 24); g.lineTo(X(0), cy + ch - 24); g.closePath();
        const gr = g.createLinearGradient(0, cy, 0, cy + ch); gr.addColorStop(0, up ? "rgba(47,208,138,.32)" : "rgba(242,84,107,.32)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fill();
        path(); g.strokeStyle = col; g.lineWidth = 5; g.lineJoin = "round"; g.stroke();
        const dot = (x, y, c, label) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.strokeStyle = "#0a0e17"; g.lineWidth = 4; g.stroke(); g.fillStyle = "#e4e9f1"; g.font = font(600, 24); g.fillText(label, Math.min(x + 16, cx + cw - 90), y - 16); };
        dot(X(0), Y(pts[0].p), "#4d8dff", "Buy");
        if (prog >= 1) dot(X(pts.length - 1), Y(pts[pts.length - 1].p), col, o.to && o.to < Date.now() - 120000 ? "Sell" : "Now");
      } else { g.fillStyle = "#66718a"; g.font = font(500, 26); g.fillText("No chart data for this period", cx + 24, cy + ch / 2); }
      // footer
      const fy = 1110;
      if (uimg) { g.save(); g.beginPath(); g.arc(78, fy, 30, 0, 7); g.clip(); g.drawImage(uimg, 48, fy - 30, 60, 60); g.restore(); }
      g.fillStyle = "#e4e9f1"; g.font = font(600, 28); g.fillText(o.user?.name ? String(o.user.name).slice(0, 22) : "A FLOW trader", uimg ? 124 : 48, fy + 10);
      g.fillStyle = "#4d8dff"; rr(48, 1170, W - 96, 64, 10); g.globalAlpha = 0.14; g.fill(); g.globalAlpha = 1;
      g.fillStyle = "#8cb4ff"; g.font = font(600, 28); g.textAlign = "center"; g.fillText("Trade the trenches on FLOW · " + location.host + location.pathname.replace(/[^/]*$/, ""), W / 2, 1211); g.textAlign = "left";
      return t;
    };
    let blob = null;
    const play = (record) => new Promise((res) => {
      let rec = null, chunks = [];
      if (record && window.MediaRecorder && cv.captureStream) {
        const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
        const type = types.find((x) => MediaRecorder.isTypeSupported(x));
        try { rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 5e6 } : undefined); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); rec.onstop = () => { blob = new Blob(chunks, { type: (type || "video/webm").split(";")[0] }); res(); }; rec.start(); } catch { rec = null; }
      }
      const t0 = performance.now();
      const loop = () => { if (stop) { rec && rec.state !== "inactive" && rec.stop(); return res(); } const ms = performance.now() - t0; frame(ms); if (ms < D + 900) requestAnimationFrame(loop); else if (rec) rec.stop(); else res(); };
      loop();
    });
    await play(true);
    if (stop) return;
    const ext = blob && blob.type.includes("mp4") ? "mp4" : "webm";
    const name = `flow-${String(coin.symbol || "trade").replace(/[^a-z0-9]/gi, "")}-${Math.round(pct)}pct.${ext}`;
    const save = F.$("#clip-save", m), share = F.$("#clip-share", m);
    if (blob) {
      save.disabled = false; share.disabled = false;
      save.onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
      const text = `${F.fmtPct(pct)} on $${coin.symbol || ""} on FLOW`;
      share.onclick = async () => {
        const file = new File([blob], name, { type: blob.type });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch {} }
        save.onclick(); window.open(`https://x.com/intent/post?text=${encodeURIComponent(text + " " + location.href.split("#")[0])}`, "_blank", "noopener");
      };
    } else { save.textContent = "Recording isn't supported in this browser"; }
    F.$("#clip-replay", m).onclick = () => play(false);
  };
})();
