/* FLOW — coin page: chart, trades, holders, buy/sell via Jupiter */
(function () {
  const F = FLOW, CFG = F.cfg;
  F.layout("home");
  const root = F.$("#coin");
  const mint = (F.qs("c") || F.qs("mint") || "").trim();

  if (!F.isAddress(mint)) {
    root.innerHTML = `<div class="empty-state"><b>Coin not found</b>Paste a contract address in the search bar, or <a href="home" style="color:var(--accent-2)">browse coins</a>.</div>`;
    return;
  }

  const S = {
    coin: null, info: null, decimals: null,
    mode: "buy", tf: F.store.get("tf", "5m"),
    slip: F.store.get("slip", CFG.defaultSlippageBps),
    quote: null, quoting: false, quoteErr: null,
    sol: null, bal: null, trades: [], tab: F.auth?.enabled ? "comments" : "trades",
  };

  /* ---------------- skeleton ---------------- */
  root.innerHTML = `
  <div class="coin-layout">
    <div class="coin-main">
      <div class="coin-head" id="head"><div class="skeleton" style="width:56px;height:56px;border-radius:14px"></div><div class="skeleton" style="width:220px;height:40px"></div></div>
      <div id="riskbar"></div>
      <div class="stats" id="stats">${Array(6).fill('<div class="skeleton" style="height:66px"></div>').join("")}</div>
      <div class="panel">
        <div class="chart-bar" id="tfbar">
          <div class="tf-group">${["1m", "5m", "15m", "1h", "4h", "1D"].map((t) => `<button data-tf="${t}">${t}</button>`).join("")}</div>
          <span class="tf-sep"></span>
          <div class="tf-group" id="pmode"><button data-pm="price">Price</button><button data-pm="mcap">MCap</button></div>
          <span class="sp"></span>
          <div class="tf-group" id="scale"><button data-sc="2" title="Percent scale">%</button><button data-sc="1" title="Log scale">log</button><button data-sc="0" title="Auto scale">auto</button></div>
          <span class="tf-sep"></span>
          <button class="tf-ic" id="ch-shot" title="Save chart image" aria-label="Save chart image"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button>
          <button class="tf-ic" id="ch-full" title="Full screen" aria-label="Full screen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
        </div>
        <div class="chart-box" id="chart"><div class="chart-msg" id="chartmsg">Loading chart…</div></div>
      </div>
      <div class="panel">
        <div class="subtabs" id="subtabs"><button data-t="comments" class="active">Comments <span class="tab-count" id="ccount"></span></button><button data-t="trades">Trades</button><button data-t="holders">Top holders</button><button data-t="about">About</button></div>
        <div id="tabbody"></div>
      </div>
    </div>
    <div class="coin-side">
      <div class="panel trade" id="trade"></div>
      <div class="panel room" id="room"></div>
      <div class="panel" id="curve" style="display:none"></div>
      <div class="panel" id="pos"></div>
      <div class="panel" id="safety"></div>
    </div>
  </div>`;

  /* ---------------- data ---------------- */
  async function loadCoin() {
    try {
      const pairs = await F.dex.tokenPairs(mint);
      const coins = F.toCoins(pairs);
      const c = coins.find((x) => x.mint === mint);
      if (c) {
        // keep description from previous load (profiles endpoint)
        if (S.coin?.description && !c.description) c.description = S.coin.description;
        if (S.live && Date.now() - S.live.at < 15000 && c.priceUsd) { c.mcap = c.mcap ? (c.mcap / c.priceUsd) * S.live.p : c.mcap; c.priceUsd = S.live.p; }
        S.coin = c;
      }
    } catch (e) { if (!S.coin) console.warn(e); }
    if (!S.coin) {
      // unknown to DexScreener (e.g. just launched) — fall back to Jupiter token info
      const t = S.info || (await F.jup.tokenInfo(mint));
      S.info = t;
      S.coin = { mint, name: F.cleanText(t?.name, 64) || "Unknown token", symbol: F.cleanText(t?.symbol, 20) || "???", image: F.safeUrl(t?.icon), priceUsd: t?.usdPrice, mcap: t?.mcap, liq: t?.liquidity, vol: {}, chg: {}, txns: {}, websites: [], socials: [], pair: null, dexId: t?.launchpad || "", onCurve: false, isPump: /pump$/.test(mint) };
    }
    document.title = `${S.coin.name} ($${S.coin.symbol}) — ${CFG.siteName}`;
    renderHead(); renderStats(); renderCurve(); renderTradeStatic(); renderRisk();
  }

  async function loadInfo() {
    S.info = await F.jup.tokenInfo(mint);
    if (S.info?.decimals != null) S.decimals = S.info.decimals;
    if (S.decimals == null) {
      try { S.decimals = (await F.rpc("getTokenSupply", [mint])).value.decimals; } catch { S.decimals = 6; }
    }
    renderStats(); renderSafety(); renderRisk();
    if (S.tab === "about") renderAbout();
  }

  /* ---------------- header + stats ---------------- */
  function socialLinks(c) {
    const out = [];
    (c.websites || []).forEach((w) => out.push(`<a class="btn btn-ghost btn-sm" href="${F.esc(w.url)}" target="_blank" rel="noopener nofollow">${F.icons.globe}${F.esc(w.label || "Website")}</a>`));
    (c.socials || []).forEach((s) => {
      const t = (s.type || s.platform || "").toLowerCase();
      const url = s.url || (t === "twitter" ? "https://x.com/" + s.handle : t === "telegram" ? "https://t.me/" + s.handle : s.handle);
      const ic = t === "twitter" || t === "x" ? F.icons.x : t === "telegram" ? F.icons.telegram : t === "discord" ? F.icons.discord : F.icons.ext;
      if (url) out.push(`<a class="btn btn-ghost btn-sm" href="${F.esc(url)}" target="_blank" rel="noopener nofollow">${ic}${F.esc(t === "twitter" ? "X" : t || "Link")}</a>`);
    });
    return out.join("");
  }
  function renderHead() {
    const c = S.coin;
    F.$("#head").innerHTML = `
      <img src="${F.img(c.image, c.mint)}" alt="${F.esc(c.symbol)}">
      <div>
        <h1>${F.esc(c.name)} <span class="tk">$${F.esc(c.symbol)}</span></h1>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
          <button class="copy" id="copyca">${F.short(c.mint, 6)} ${F.icons.copy}</button>
          ${c.onCurve ? '<span class="badge blue">Bonding curve</span>' : c.isPump ? '<span class="badge">Graduated</span>' : ""}
          ${c.dexId ? `<span class="badge">${F.esc(c.dexId)}</span>` : ""}
          ${c.createdAt ? `<span class="muted" style="font-size:12px">Created ${F.ago(c.createdAt)} ago</span>` : ""}
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-ghost btn-sm" data-star="${c.mint}" style="position:static">${F.watch.has(c.mint) ? F.icons.starFill : F.icons.star}</button>
        <button class="btn btn-ghost btn-sm" id="share">${F.icons.copy}Share</button>
        ${F.lobby ? `<button class="btn btn-ghost btn-sm" id="tolobby">${F.ic("users")} Share to lobby</button>` : ""}
        ${F.alertModal ? `<button class="btn btn-ghost btn-sm" id="alertbtn">${F.icons.bell}Alert</button>` : ""}
        ${F.callToTeam ? `<button class="btn btn-ghost btn-sm" id="callteam">${F.ic("target")} Call to team</button>` : ""}
        ${c.dsUrl ? `<a class="btn btn-ghost btn-sm" href="${F.esc(c.dsUrl)}" target="_blank" rel="noopener">DEX Screener ${F.icons.ext}</a>` : ""}
        <a class="btn btn-ghost btn-sm" href="https://solscan.io/token/${c.mint}" target="_blank" rel="noopener">Solscan ${F.icons.ext}</a>
      </div>`;
    F.$("#copyca").onclick = () => F.copy(c.mint, "Contract address copied");
    F.$("#share").onclick = () => F.copy(location.href, "Link copied");
    const tl = F.$("#tolobby"); if (tl) tl.onclick = () => F.lobby.shareCoin(c.mint, c.symbol);
    const ab = F.$("#alertbtn"); if (ab) ab.onclick = () => F.alertModal(S.coin);
    const ct = F.$("#callteam"); if (ct) ct.onclick = () => F.callToTeam(S.coin);
  }
  function renderStats() {
    const c = S.coin; if (!c) return;
    const t24 = c.txns?.h24 || {};
    const holders = S.info?.holderCount;
    F.$("#stats").innerHTML = [
      ["Price", F.price(c.priceUsd)],
      ["Market cap", F.usd(c.mcap)],
      ["Liquidity", F.usd(c.liq)],
      ["Volume 24h", F.usd(c.vol?.h24)],
      ["Change 24h", F.pct(c.chg?.h24)],
      ["Holders", holders ? Number(holders).toLocaleString() : "—"],
      ["Buys / Sells 24h", t24.buys != null ? `<span class="up">${t24.buys.toLocaleString()}</span> / <span class="down">${t24.sells.toLocaleString()}</span>` : "—"],
    ].map(([l, v]) => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div></div>`).join("");
    const lp = F.$("#lastp"); if (lp) lp.innerHTML = `${F.price(c.priceUsd)} · 1h ${F.pct(c.chg?.h1)}`;
  }
  function renderCurve() {
    const c = S.coin, el = F.$("#curve");
    if (!c.onCurve || c.progress == null) { el.style.display = "none"; return; }
    el.style.display = "";
    el.innerHTML = `<div class="curve"><div class="top"><b>Bonding curve progress</b><b class="up">${c.progress.toFixed(1)}%</b></div>
      <div class="progress"><i style="width:${c.progress}%"></i></div>
      <p class="note">When the market cap reaches about ${F.usd(CFG.graduationMcapUsd)}, this coin graduates from the pump.fun bonding curve to PumpSwap. Estimate based on market cap.</p></div>`;
  }
  function renderSafety() {
    const t = S.info, el = F.$("#safety");
    if (!t) { el.innerHTML = `<h3>Token checks</h3><p class="muted" style="margin:0">No audit data available for this token.</p>`; return; }
    const a = t.audit || {};
    const row = (label, ok, txt) => `<div class="trade-row"><span>${label}</span><b class="${ok === true ? "up" : ok === false ? "down" : ""}">${txt}</b></div>`;
    el.innerHTML = `<h3>Token checks</h3>
      ${row("Mint authority", a.mintAuthorityDisabled === true ? true : a.mintAuthorityDisabled === false ? false : null, a.mintAuthorityDisabled ? "Disabled" : a.mintAuthorityDisabled === false ? "Enabled" : "Unknown")}
      ${row("Freeze authority", a.freezeAuthorityDisabled === true ? true : a.freezeAuthorityDisabled === false ? false : null, a.freezeAuthorityDisabled ? "Disabled" : a.freezeAuthorityDisabled === false ? "Enabled" : "Unknown")}
      ${a.topHoldersPercentage != null ? row("Top 10 holders", a.topHoldersPercentage < 30, a.topHoldersPercentage.toFixed(1) + "%") : ""}
      ${a.devBalancePercentage != null ? row("Dev holds", a.devBalancePercentage < 5, a.devBalancePercentage.toFixed(2) + "%") : ""}
      ${t.organicScoreLabel ? row("Organic activity", t.organicScoreLabel === "high" ? true : t.organicScoreLabel === "low" ? false : null, t.organicScoreLabel) : ""}
      ${t.isVerified ? row("Jupiter verified", true, "Yes") : ""}
      <p class="note">Automated checks from Jupiter. Not a guarantee — always do your own research.</p>
      ${F.auth?.enabled ? `<button class="btn btn-ghost btn-sm" style="width:100%;margin-top:8px" data-report="coin:${mint}">${F.icons.flag}Report as scam</button>` : ""}`;
  }

  /* ---------------- risk warnings ---------------- */
  let coinReports = 0, riskOpen = false;
  const riskAck = new Set(F.store.get("riskAck", []));
  function risk() { return F.coinRisk ? F.coinRisk(S.coin, S.info, coinReports) : { level: "unknown", flags: [] }; }
  function renderRisk() {
    const el = F.$("#riskbar"); if (!el) return;
    const r = risk();
    if (r.level !== "high" && r.level !== "medium") { el.innerHTML = ""; return; }
    const hi = r.level === "high";
    el.innerHTML = `<div class="riskbar ${hi ? "hi" : "md"}">
      <button class="riskbar-top" id="risktoggle"><span class="riskbar-ic">${hi ? F.ic("warn") : "!"}</span>
        <span class="riskbar-main"><b>${hi ? "High risk — be careful with this coin" : "Some risk signals"}</b><span>${r.flags.map((f) => F.esc(f.title)).slice(0, 3).join(" · ")}${r.flags.length > 3 ? ` · +${r.flags.length - 3} more` : ""}</span></span>
        <span class="riskbar-more">${riskOpen ? "Hide" : "Details"}</span></button>
      ${riskOpen ? `<ul class="riskbar-list">${r.flags.map((f) => `<li class="${f.sev}"><b>${F.esc(f.title)}</b> — ${F.esc(f.text)}</li>`).join("")}</ul>
        <p class="riskbar-note">Automated checks plus member reports. Low risk never means safe — only trade what you can afford to lose.</p>` : ""}</div>`;
    F.$("#risktoggle").onclick = () => { riskOpen = !riskOpen; renderRisk(); };
  }
  F.coinReports && F.coinReports(mint).then((n) => { coinReports = n; renderRisk(); });
  document.addEventListener("flow:reported", (e) => { if (e.detail.kind === "coin" && e.detail.id === mint) { coinReports++; renderRisk(); } });
  function riskGate(then) {
    const r = risk();
    if (r.level !== "high" || riskAck.has(mint)) return false;
    const m = F.h(`<div class="modal-bg"><div class="modal" style="max-width:440px">
      <h3 style="margin:0 0 6px">${F.ic("warn")} High-risk coin</h3>
      <p style="margin:0 0 10px;font-size:13px">Before you buy $${F.esc(S.coin.symbol)}, know that:</p>
      <ul class="riskbar-list" style="margin:0 0 12px">${r.flags.filter((f) => f.sev === "high").map((f) => `<li class="high"><b>${F.esc(f.title)}</b> — ${F.esc(f.text)}</li>`).join("")}</ul>
      <label class="report-opt"><input type="checkbox" id="riskok"><span>I understand I could lose everything I put in.</span></label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn btn-ghost" data-x>Cancel</button><button class="btn btn-primary" id="riskgo" disabled>Buy anyway</button></div>
    </div></div>`);
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-x]")) m.remove(); });
    document.body.appendChild(m);
    F.$("#riskok", m).onchange = (e) => { F.$("#riskgo", m).disabled = !e.target.checked; };
    F.$("#riskgo", m).onclick = () => { riskAck.add(mint); F.store.set("riskAck", [...riskAck].slice(-200)); m.remove(); then(); };
    return true;
  }

  /* ---------------- chart ----------------
     1m+ candles come from GeckoTerminal. Second candles (1s/15s/30s) aren't in the free API,
     so we build them ourselves from the individual trades (each has its exact second) and poll live. */
  let chart, candles, volume, chartPool = null, chartBox = null, legend = null, lastData = [];
  const TF = { "1m": ["minute", 1], "5m": ["minute", 5], "15m": ["minute", 15], "1h": ["hour", 1], "4h": ["hour", 4], "1D": ["day", 1] };
  if (!TF[S.tf]) S.tf = "5m";
  S.pm = F.store.get("pm", "price"); S.sc = F.store.get("sc", "0");
  const supply = () => (S.coin?.mcap && S.coin?.priceUsd ? S.coin.mcap / S.coin.priceUsd : 0);
  const mult = () => (S.pm === "mcap" && supply() ? supply() : 1);
  function priceFmt(p) { if (S.pm === "mcap") return F.usd(p, { k: 2 }); return p >= 1 ? p.toFixed(4) : F.tinyNum(p); }
  const fmtVol = (v) => (v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1e3 ? (v / 1e3).toFixed(2) + "K" : (+v).toFixed(2));
  function initChart() {
    if (chart || !window.LightweightCharts) return;
    const el = F.$("#chart");
    el.innerHTML = `<div class="ch-legend" id="chleg"></div><div class="ch-canvas" id="chcv"></div><div class="chart-msg" id="chartmsg">Loading chart…</div>`;
    chartBox = F.$("#chcv", el); legend = F.$("#chleg", el);
    chart = LightweightCharts.createChart(chartBox, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: "#687186", fontFamily: "IBM Plex Mono, monospace" },
      grid: { vertLines: { color: "rgba(255,255,255,.04)" }, horzLines: { color: "rgba(255,255,255,.04)" } },
      rightPriceScale: { borderColor: "#1b202b", mode: +S.sc },
      timeScale: { borderColor: "#1b202b", timeVisible: true, secondsVisible: false, rightOffset: 6,
        tickMarkFormatter: (t, type) => { const d = new Date(t * 1000); return type <= 1 ? d.toLocaleDateString([], type === 0 ? { year: "numeric" } : { month: "short" }) : type === 2 ? d.toLocaleDateString([], { day: "numeric", month: "short" }) : d.toLocaleTimeString([], type === 4 ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false } : { hour: "2-digit", minute: "2-digit", hour12: false }); } },
      crosshair: { mode: 0 },
      localization: { priceFormatter: (p) => priceFmt(p), timeFormatter: (t) => new Date(t * 1000).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) },
    });
    candles = chart.addCandlestickSeries({
      upColor: "#2fd08a", downColor: "#f2546b", borderUpColor: "#2fd08a", borderDownColor: "#f2546b", wickUpColor: "#2fd08a", wickDownColor: "#f2546b",
      priceFormat: { type: "custom", formatter: (p) => priceFmt(p), minMove: 1e-12 },
    });
    volume = chart.addHistogramSeries({ priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    chart.subscribeCrosshairMove((p) => {
      S.hover = p?.time != null;
      const d = p?.time != null ? p.seriesData.get(candles) : null;
      const v = p?.time != null ? p.seriesData.get(volume) : null;
      drawLegend(d, v?.value);
    });
  }
  function drawLegend(d, vol) {
    if (!legend) return;
    if (!d) { const l = lastData[lastData.length - 1]; if (!l) { legend.innerHTML = ""; return; } const m = mult(); d = { open: l.open * m, high: l.high * m, low: l.low * m, close: l.close * m }; vol = l.value; }
    const ch = d.close - d.open, pc = d.open ? (ch / d.open) * 100 : 0, cls = ch >= 0 ? "up" : "down";
    const sym = F.esc(S.coin?.symbol || "");
    legend.innerHTML = `<span class="lg-t">${sym} · ${S.tf} · ${S.pm === "mcap" ? "MCap" : "Price"}</span>
      <span>O<b class="${cls}">${priceFmt(d.open)}</b></span><span>H<b class="${cls}">${priceFmt(d.high)}</b></span><span>L<b class="${cls}">${priceFmt(d.low)}</b></span><span>C<b class="${cls}">${priceFmt(d.close)}</b></span>
      <span class="${cls}">${pc >= 0 ? "+" : ""}${pc.toFixed(2)}%</span><span class="lg-v">Vol <b>${vol != null ? "$" + fmtVol(vol) : "—"}</b></span>`;
  }


  function paint(data, fit) {
    const m = mult();
    data = applyTicks(data);
    lastData = data;
    candles.setData(data.map(({ time, open, high, low, close }) => ({ time, open: open * m, high: high * m, low: low * m, close: close * m })));
    volume.setData(data.map((d) => ({ time: d.time, value: d.value, color: d.close >= d.open ? "rgba(47,208,138,.32)" : "rgba(242,84,107,.32)" })));
    F.$("#chartmsg")?.remove();
    drawLegend();
    if (fit) {
      const n = data.length, show = 140;
      if (n > show) chart.timeScale().setVisibleLogicalRange({ from: n - show, to: n + 4 }); else chart.timeScale().fitContent();
    }
  }
  /* ---------- live price ----------
     The candle API runs ~1 min behind, so the newest candles are built here from live ticks.
     Ticks come straight from the coin's pool on Solana over a websocket (every block, ~0.4s);
     if that can't be used (unknown pool type, connection blocked) we fall back to polling Jupiter. */
  const ticks = []; // { t: seconds, p: usd, v: usd volume }
  const resOf = () => { const [tf, a] = TF[S.tf]; return { minute: 60, hour: 3600, day: 86400 }[tf] * a; };
  const newBar = (time, prevClose, p) => ({ time, open: prevClose, high: Math.max(prevClose, p), low: Math.min(prevClose, p), close: p, value: 0 });
  function applyTicks(data) {
    if (!ticks.length || !data.length) return data;
    const res = resOf(), out = data.slice(), apiLast = data[data.length - 1].time;
    let last = { ...out[out.length - 1] }; out[out.length - 1] = last;
    for (const k of ticks) {
      const b = Math.floor(k.t / res) * res;
      if (b < last.time) continue;
      if (b > last.time) {
        const gap = Math.min(600, (b - last.time) / res - 1);
        for (let i = 1; i <= gap; i++) out.push(newBar(last.time + i * res, last.close, last.close));
        last = newBar(b, last.close, k.p); out.push(last);
      } else { last.high = Math.max(last.high, k.p); last.low = Math.min(last.low, k.p); last.close = k.p; }
      if (b > apiLast) last.value += k.v || 0; // the API already counted volume for its own candles
    }
    return out;
  }
  function onTick(p, v = 0) {
    if (!(p > 0)) return;
    const now = Date.now() / 1000;
    ticks.push({ t: now, p, v });
    while (ticks.length && ticks[0].t < now - 86400) ticks.shift();
    if (ticks.length > 20000) ticks.splice(0, ticks.length - 20000);
    S.live = { p, at: Date.now() };
    const c = S.coin;
    if (c) { if (c.priceUsd && c.mcap) c.mcap = (c.mcap / c.priceUsd) * p; c.priceUsd = p; }
    S.statsDirty = true;
    liveTrade();
    if (!chart) return;
    if (!lastData.length) { const r0 = resOf(); paint([newBar(Math.floor(now / r0) * r0, p, p)], false); return; }
    const res = resOf(), m = mult(), b = Math.floor(now / res) * res;
    let last = lastData[lastData.length - 1];
    if (b < last.time) return;
    if (b === last.time) { last.high = Math.max(last.high, p); last.low = Math.min(last.low, p); last.close = p; }
    else {
      const gap = Math.min(600, (b - last.time) / res - 1);
      for (let i = 1; i <= gap; i++) { const f = newBar(last.time + i * res, last.close, last.close); lastData.push(f); candles.update({ time: f.time, open: f.open * m, high: f.high * m, low: f.low * m, close: f.close * m }); }
      last = newBar(b, last.close, p); lastData.push(last);
    }
    last.value += v;
    candles.update({ time: last.time, open: last.open * m, high: last.high * m, low: last.low * m, close: last.close * m });
    volume.update({ time: last.time, value: last.value, color: last.close >= last.open ? "rgba(47,208,138,.32)" : "rgba(242,84,107,.32)" });
    if (!S.hover) drawLegend();
  }
  // the stat boxes re-render at most 4x a second
  setInterval(() => { if (S.statsDirty) { S.statsDirty = false; renderStats(); } }, 250);

  // ----- on-chain feed -----
  const PROG = { pumpCurve: "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P", pumpSwap: "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA", rayV4: "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8", rayCpmm: "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C" };
  const WSOL = "So11111111111111111111111111111111111111112";
  const USDC = ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"];
  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const b58 = (u8) => { let n = 0n; for (const x of u8) n = n * 256n + BigInt(x); let o = ""; while (n > 0n) { o = B58[Number(n % 58n)] + o; n /= 58n; } for (const x of u8) { if (x) break; o = "1" + o; } return o; };
  const b64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  const rpcCall = async (method, params) => { const r = await fetch(F.cfg.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result; };
  const feed = { ws: null, ok: false, kind: null, cur: {}, base: null, qMint: null, tries: 0, timer: null, solUsd: 0 };
  async function refreshSolUsd() { try { const v = await F.solUsd(); if (v > 0) feed.solUsd = v; } catch {} }
  async function startFeed() {
    const c = S.coin; if (!c?.pair || feed.ws || feed.starting || feed.unsupported || !window.WebSocket) return;
    feed.starting = true;
    try { await openFeed(c); } finally { feed.starting = false; }
  }
  async function openFeed(c) {
    const solP = feed.solUsd ? null : refreshSolUsd();
    let plan;
    try {
      const a = await rpcCall("getAccountInfo", [c.pair, { encoding: "base64" }]);
      if (solP) await solP;
      const owner = a?.value?.owner, d = a?.value ? b64(a.value.data[0]) : null;
      const key = (o) => b58(d.slice(o, o + 32));
      if (owner === PROG.pumpCurve) {
        const sup = await rpcCall("getTokenSupply", [mint]);
        feed.dec = sup?.value?.decimals;
        if (feed.dec != null) plan = { kind: "curve", accounts: [c.pair] };
      }
      else if (owner === PROG.pumpSwap) plan = { kind: "vaults", accounts: [key(139), key(171)] };
      else if (owner === PROG.rayV4) plan = { kind: "vaults", accounts: [key(336), key(368)] };
      else if (owner === PROG.rayCpmm) plan = { kind: "vaults", accounts: [key(72), key(104)] };
    } catch {}
    if (!plan) { feed.unsupported = true; return; } // other pool types: Jupiter polling keeps working
    feed.kind = plan.kind;
    const url = F.cfg.rpcUrl.replace(/^http/, "ws");
    let ws;
    try { ws = new WebSocket(url); } catch { return; }
    feed.ws = ws;
    ws.onopen = () => {
      feed.tries = 0; feed.cur = {}; feed.base = null; feed.lastQ = null;
      plan.accounts.forEach((acc, i) => ws.send(JSON.stringify({ jsonrpc: "2.0", id: i + 1, method: "accountSubscribe", params: [acc, { encoding: plan.kind === "curve" ? "base64" : "jsonParsed", commitment: "processed" }] })));
      // seed vault balances so the first swap already gives a price
      if (plan.kind === "curve") rpcCall("getAccountInfo", [plan.accounts[0], { encoding: "base64" }]).then((r) => r?.value && curve(b64(r.value.data[0]), r.value.lamports)).catch(() => {});
      if (plan.kind === "vaults") rpcCall("getMultipleAccounts", [plan.accounts, { encoding: "jsonParsed" }]).then((r) => (r?.value || []).forEach((v) => v && vault(v.data.parsed.info))).catch(() => {});
    };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.method !== "accountNotification") return;
      feed.ok = true; feed.at = Date.now();
      const val = m.params?.result?.value; if (!val) return;
      if (feed.kind === "curve") curve(b64(val.data[0]), val.lamports); else { vault(val.data.parsed.info); clearTimeout(feed.t); feed.t = setTimeout(priceFromVaults, 40); }
    };
    ws.onclose = () => {
      feed.ws = null; feed.ok = false;
      if (document.hidden) return; // restarted when the tab is visible again
      const wait = Math.min(30000, 1000 * 2 ** feed.tries++);
      clearTimeout(feed.timer); feed.timer = setTimeout(startFeed, wait);
    };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  // Price = SOL moved / tokens moved in each swap (the real execution price, like DEX Screener shows).
  // Reading the plain vault ratio is wrong for some pools (fees and other balances sit in the vaults).
  function vault(info) {
    if (!info?.mint) return;
    const amt = +info.tokenAmount.uiAmountString;
    if (info.mint === mint) feed.cur.T = amt; else { feed.cur.Q = amt; feed.qMint = info.mint; }
    if (!feed.base && feed.cur.T != null && feed.cur.Q != null) feed.base = { ...feed.cur };
  }
  function priceFromVaults() {
    const cur = feed.cur, base = feed.base;
    if (cur.T == null || cur.Q == null || !base) return;
    const dT = cur.T - base.T, dQ = cur.Q - base.Q;
    feed.base = { ...cur };
    if (!dT || !dQ || Math.sign(dT) === Math.sign(dQ)) return; // not a swap (fees, liquidity changes)
    const usdPer = feed.qMint === WSOL ? feed.solUsd : USDC.includes(feed.qMint) ? 1 : 0;
    if (!usdPer) return;
    const p = (Math.abs(dQ) / Math.abs(dT)) * usdPer;
    // ignore odd prints (several opposite swaps in one block can net out to nonsense)
    const recent = ticks.slice(-5).map((k) => k.p).sort((a, b) => a - b);
    const ref = recent.length >= 3 ? recent[Math.floor(recent.length / 2)] : S.live?.p || S.coin?.priceUsd;
    if (ref && (p > ref * 1.15 || p < ref / 1.15)) {
      // a real move shows up again in the next swap; one lone print far away is netting noise
      if (!feed.oddP || Math.abs(p / feed.oddP - 1) > 0.06) { feed.oddP = p; return; }
    }
    feed.oddP = null;
    onTick(p, Math.abs(dQ) * usdPer);
  }
  // bonding curve: spot price = virtual SOL / virtual tokens (token decimals read from the mint)
  function curve(d, lamports) {
    if (!d || d.length < 49 || d[48] || !feed.dec || !feed.solUsd) return; // finished curve: trades on its new pool
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const vTok = Number(dv.getBigUint64(8, true)) / 10 ** feed.dec, vSol = Number(dv.getBigUint64(16, true)) / 1e9;
    if (!(vTok > 0)) return;
    const sol = lamports / 1e9, v = feed.lastQ != null ? Math.abs(sol - feed.lastQ) * feed.solUsd : 0;
    feed.lastQ = sol;
    onTick((vSol / vTok) * feed.solUsd, v);
  }
  setInterval(refreshSolUsd, 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (!feed.ws) startFeed();
    else if (Date.now() - (feed.at || 0) > 15000) { feed.tries = 0; try { feed.ws.close(); } catch {} } // reconnects right away
    if (Date.now() - (S.chartAt || 0) > 20000) loadChart(false);
  });
  // keep the connection open on quiet coins (idle sockets get closed by the server)
  setInterval(() => { if (feed.ws?.readyState === 1) try { feed.ws.send(JSON.stringify({ jsonrpc: "2.0", id: 0, method: "ping" })); } catch {} }, 30000);

  // fallback: Jupiter price (a second or two behind) while the on-chain feed isn't delivering
  let tickBusy = false, tickWait = 0;
  async function pollPrice() {
    if (feed.ok && Date.now() - (feed.at || 0) < 20000) return;
    if (tickBusy || document.hidden || Date.now() < tickWait) return;
    tickBusy = true;
    try {
      const r = await fetch(`https://lite-api.jup.ag/price/v3?ids=${mint}`, { cache: "no-store" });
      if (r.status === 429) tickWait = Date.now() + 10000;
      else if (r.ok) { const j = await r.json(); onTick(+j?.[mint]?.usdPrice); }
    } catch {} finally { tickBusy = false; }
  }
  setInterval(pollPrice, 1500);

  function saveCandles(ck, data) {
    try {
      const idx = JSON.parse(localStorage.getItem("flow_oc_idx") || "[]").filter((k) => k !== ck);
      idx.push(ck);
      while (idx.length > 12) localStorage.removeItem(idx.shift());
      localStorage.setItem(ck, JSON.stringify({ at: Date.now(), d: data.slice(-400) }));
      localStorage.setItem("flow_oc_idx", JSON.stringify(idx));
    } catch {}
  }
  /* The candle API is ~1 minute behind. Its trade list is only a few seconds behind, so the trades
     between its last candle and the first live tick are added as ticks: no flat gap before "now". */
  const bfSeen = new Set();
  async function backfill(pool, apiLast) {
    try {
      const tr = await F.gecko.trades(pool, 4000);
      const firstLive = ticks.find((k) => !k.bf)?.t ?? Infinity;
      const add = tr.filter((t) => t.price > 0 && t.tx && !bfSeen.has(t.tx) && t.time / 1000 >= apiLast && t.time / 1000 < firstLive)
        .map((t) => { bfSeen.add(t.tx); return { t: t.time / 1000, p: t.price, v: t.usd || 0, bf: true }; });
      if (!add.length) return;
      ticks.push(...add); ticks.sort((a, b) => a.t - b.t);
    } catch {}
  }
  async function loadChart(fit) {
    const c = S.coin;
    F.$$("#tfbar [data-tf]").forEach((b) => b.classList.toggle("active", b.dataset.tf === S.tf));
    F.$$("#pmode [data-pm]").forEach((b) => b.classList.toggle("active", b.dataset.pm === S.pm));
    F.$$("#scale [data-sc]").forEach((b) => b.classList.toggle("active", b.dataset.sc === S.sc));
    if (!c?.pair) { F.$("#chart").innerHTML = `<div class="chart-msg">No trading pool found yet.<br>You can still try to trade — Jupiter will find a route if one exists.</div>`; return; }
    if (!window.LightweightCharts) { F.$("#chart").innerHTML = `<div class="chart-msg">The chart couldn't load. <a href="https://dexscreener.com/solana/${F.esc(c.pair)}" target="_blank" rel="noopener">Open on DEX Screener</a></div>`; return; }
    initChart();
    const [tf, agg] = TF[S.tf];
    const ck = `flow_oc:${c.pair}:${S.tf}`;
    // a coin opened before shows its last candles at once, then updates
    if (!lastData.length || chartPool !== c.pair || S.chartTf !== S.tf) {
      S.chartTf = S.tf;
      try { const sv = JSON.parse(localStorage.getItem(ck) || "null"); if (sv && Date.now() - sv.at < 6 * 3600e3 && sv.d?.length) { paint(sv.d, true); chartPool = c.pair; } } catch {}
    }
    startFeed();
    S.chartAt = Date.now();
    try {
      const data = await F.gecko.ohlcv(c.pair, tf, agg, 1000);
      if (!data.length) throw new Error("no candles");
      await backfill(c.pair, data[data.length - 1].time);
      paint(data, fit || chartPool !== c.pair);
      chartPool = c.pair;
      saveCandles(ck, data);
    } catch (e) {
      // usually the free chart API rate limit: keep what's on screen and retry shortly
      if (!lastData.length) {
        const m = F.$("#chartmsg") || F.h('<div class="chart-msg" id="chartmsg"></div>');
        if (!m.isConnected) F.$("#chart").appendChild(m);
        m.textContent = "Loading chart…";
      }
      clearTimeout(S.chartRetry); S.chartRetry = setTimeout(() => loadChart(!lastData.length), lastData.length ? 8000 : 2000);
    }
  }
  F.$("#tfbar").onclick = (e) => {
    const t = e.target.closest("[data-tf],[data-pm],[data-sc],#ch-shot,#ch-full"); if (!t) return;
    if (t.id === "ch-shot") { if (!chart) return; const cv = chart.takeScreenshot(); const a = document.createElement("a"); a.href = cv.toDataURL("image/png"); a.download = `flow-${(S.coin?.symbol || "chart").replace(/[^a-z0-9]/gi, "")}-${S.tf}.png`; a.click(); return; }
    if (t.id === "ch-full") { const box = F.$("#chart").closest(".panel"); if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen?.(); return; }
    if (t.dataset.pm) { S.pm = t.dataset.pm; F.store.set("pm", S.pm); if (S.pm === "mcap" && !supply()) { S.pm = "price"; F.toast("Market cap isn't known for this coin yet", "", "warn"); } if (lastData.length && chart) paint(lastData, false); loadChart(false); return; }
    if (t.dataset.sc) { S.sc = t.dataset.sc; F.store.set("sc", S.sc); chart && chart.applyOptions({ rightPriceScale: { mode: +S.sc } }); loadChart(false); return; }
    S.tf = t.dataset.tf; F.store.set("tf", S.tf);
    loadChart(true);
  };

  /* ---------------- trades / holders / about ---------------- */
  F.$("#subtabs").onclick = (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    S.tab = b.dataset.t;
    F.$$("#subtabs button").forEach((x) => x.classList.toggle("active", x === b));
    if (S.tab === "comments") renderComments(); else if (S.tab === "trades") renderTrades(); else if (S.tab === "holders") loadHolders(); else renderAbout();
  };
  function renderComments() {
    const b = F.$("#tabbody");
    if (!F.renderCoinThread) { b.innerHTML = `<p class="muted">Comments aren't available.</p>`; return; }
    F.renderCoinThread(b, mint);
  }
  async function loadTrades() {
    if (!S.coin?.pair) { S.trades = []; if (S.tab === "trades") renderTrades(); return; }
    try { S.trades = await F.gecko.trades(S.coin.pair); } catch { S.tradesErr = true; }
    if (S.tab === "trades") renderTrades();
  }
  function renderTrades() {
    const b = F.$("#tabbody");
    if (!S.trades.length) { b.innerHTML = `<p class="muted">${S.tradesErr ? "Trade feed unavailable right now." : S.coin?.pair ? "Loading trades…" : "No trades yet."}</p>`; return; }
    const quoteSym = S.coin.quote?.symbol || "SOL";
    b.innerHTML = `<div class="table-wrap" style="border:0;background:none"><table class="t" style="min-width:640px"><thead><tr><th>Account</th><th>Type</th><th class="num">${quoteSym}</th><th class="num">${F.esc(S.coin.symbol)}</th><th class="num">USD</th><th class="num">Price</th><th class="num">Time</th><th class="num">Tx</th></tr></thead><tbody>
      ${S.trades.slice(0, 50).map((t) => `<tr>
        <td><a href="profile?a=${t.trader}" style="display:flex;align-items:center;gap:8px"><img src="${F.avatar(t.trader)}" data-wavatar="${t.trader}" alt="" style="width:20px;height:20px;border-radius:50%;object-fit:cover"><span class="mono" data-wname="${t.trader}">${F.short(t.trader)}</span></a></td>
        <td><span class="${t.kind === "buy" ? "up" : "down"}" style="font-weight:700">${t.kind === "buy" ? "Buy" : "Sell"}</span></td>
        <td class="num">${F.num(t.quoteAmt, 3)}</td><td class="num">${F.num(t.tokenAmt)}</td><td class="num">${F.usd(t.usd)}</td><td class="num">${F.price(t.price)}</td>
        <td class="num muted">${F.ago(t.time)}</td>
        <td class="num"><a href="${F.solscanTx(t.tx)}" target="_blank" rel="noopener" class="muted">${F.icons.ext.replace("<svg", '<svg width="14" height="14"')}</a></td></tr>`).join("")}
    </tbody></table></div>`;
    F.fillNames(b);
  }
  async function loadHolders() {
    const b = F.$("#tabbody");
    b.innerHTML = `<p class="muted">Loading holders…</p>`;
    try {
      const [largest, supply] = await Promise.all([F.rpc("getTokenLargestAccounts", [mint, { commitment: "confirmed" }]), F.rpc("getTokenSupply", [mint])]);
      const total = Number(supply.value.uiAmount) || 1;
      const accs = largest.value.slice(0, 20);
      let owners = {};
      try {
        const m = await F.rpc("getMultipleAccounts", [accs.map((a) => a.address), { encoding: "jsonParsed" }]);
        m.value.forEach((v, i) => { owners[accs[i].address] = v?.data?.parsed?.info?.owner; });
      } catch {}
      if (S.tab !== "holders") return;
      b.innerHTML = accs.map((a, i) => {
        const owner = owners[a.address] || a.address;
        const pct = (Number(a.uiAmount) / total) * 100;
        const isPool = S.coin.pair && owner === S.coin.pair;
        return `<div class="holder-row"><div style="flex:1;min-width:0"><span class="muted" style="display:inline-block;width:24px">${i + 1}.</span>
          <a href="profile?a=${owner}" class="mono">${F.short(owner, 5)}</a> ${isPool ? '<span class="badge blue">Pool / curve</span>' : ""}
          <div class="bar" style="width:${Math.min(100, pct)}%"></div></div><b style="margin-left:12px">${pct.toFixed(2)}%</b></div>`;
      }).join("") + `<p class="note">Top 20 token accounts. Total supply ${F.num(total)}.</p>`;
    } catch (e) {
      b.innerHTML = `<p class="muted">Holder data needs a Solana RPC endpoint. ${F.esc(e.message)}</p>${S.info?.audit?.topHoldersPercentage != null ? `<p>Top 10 holders own <b>${S.info.audit.topHoldersPercentage.toFixed(1)}%</b> of supply.</p>` : ""}`;
    }
  }
  function renderAbout() {
    const c = S.coin, t = S.info || {};
    F.$("#tabbody").innerHTML = `
      ${c.description ? `<p>${F.esc(c.description)}</p>` : `<p class="muted">No description provided by the creator.</p>`}
      ${socialLinks(c) ? `<div class="links-row" style="margin:12px 0">${socialLinks(c)}</div>` : ""}
      <div class="trade-row"><span>Contract</span><b class="mono">${F.short(c.mint, 8)}</b></div>
      ${c.pair ? `<div class="trade-row"><span>Pool</span><b class="mono">${F.short(c.pair, 8)}</b></div>` : ""}
      ${c.dexId ? `<div class="trade-row"><span>Market</span><b>${F.esc(c.dexId)}</b></div>` : ""}
      ${c.fdv ? `<div class="trade-row"><span>FDV</span><b>${F.usd(c.fdv)}</b></div>` : ""}
      ${t.circSupply ? `<div class="trade-row"><span>Circulating supply</span><b>${F.num(t.circSupply)}</b></div>` : ""}
      ${S.decimals != null ? `<div class="trade-row"><span>Decimals</span><b>${S.decimals}</b></div>` : ""}
      ${c.createdAt ? `<div class="trade-row"><span>Pool created</span><b>${new Date(c.createdAt).toLocaleString()}</b></div>` : ""}`;
  }

  /* ---------------- trade panel ----------------
     Amounts can be typed in SOL or USD (buy) and in the coin or USD (sell).
     Paper mode swaps the whole box to $100 practice money at live prices. */
  S.paper = F.paper ? F.paper.on() : false;
  S.unit = { buy: F.store.get("unitBuy", "sol"), sell: F.store.get("unitSell", "coin") };
  S.pacc = null; S.solUsd = null;
  const PAPER_QUICK = [10, 25, 50];
  const LIVE_USD_QUICK = [5, 10, 25, 50];
  const livePx = () => (S.live && Date.now() - S.live.at < 20000 ? S.live.p : S.coin?.priceUsd) || 0;
  const pPos = () => (S.pacc?.positions || []).find((p) => p.mint === mint) || null;
  const pHeld = () => Math.max(0, +(pPos()?.held || 0));
  const unitNow = () => S.unit[S.mode];
  const isUsd = () => unitNow() === "usd";
  const fmtIn = (v) => String(+(+v).toPrecision(8));
  async function refreshSol() { try { const v = await F.solUsd(); if (v > 0) S.solUsd = v; } catch {} }

  function renderTradeStatic() {
    if (F.$("#trade").dataset.ready) { updateTradeLabels(); return; }
    F.$("#trade").dataset.ready = 1;
    F.$("#trade").innerHTML = `
      <div class="bs"><button class="buy active" data-m="buy">Buy</button><button class="sell" data-m="sell">Sell</button></div>
      <div class="pm-banner" id="pmban">${F.ic("sparkle")}<span>Paper mode: practice money at live prices, nothing leaves your wallet. Switch it off with <b>Paper</b> at the top.</span></div>
      <div class="trade-row" style="padding-top:0"><span id="balLabel">Balance</span><b id="balVal">—</b></div>
      <div class="field"><input id="amt" inputmode="decimal" placeholder="0.00" autocomplete="off" aria-label="Amount"><div class="unit-sw" id="unitsw" role="group" aria-label="Amount in"></div></div>
      <div class="conv" id="conv"></div>
      <div class="quick" id="quick"></div>
      <div id="qinfo"></div>
      <button class="btn btn-primary" id="go">Connect wallet</button>
      <details style="margin-top:12px" id="slipbox"><summary class="muted" style="cursor:pointer;font-size:13px">Slippage: <b id="slipLbl"></b></summary>
        <div class="slip" style="margin-top:8px" id="slip">${[100, 500, 1000, 2000].map((v) => `<button data-s="${v}">${v / 100}%</button>`).join("")}<input id="slipc" placeholder="Custom %" inputmode="decimal"></div>
        <p class="note">Meme coins move fast — higher slippage makes trades more likely to succeed but you may get a worse price.</p></details>
      <p class="note" id="tnote-live">Swaps are routed by Jupiter and signed in your wallet.<span id="feenote"></span></p>
      <p class="note" id="tnote-paper">Paper trades fill at the live price, with no slippage or fees. <a href="leaderboard?tab=paper">Paper leaderboard</a></p>`;
    F.feeReady().then((ok) => { const n = F.$("#feenote"); if (n && ok) n.textContent = ` A ${CFG.platformFeeBps / 100}% ${CFG.siteName} fee applies to each trade.`; });
    F.$(".bs").onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) setMode(b.dataset.m); };
    F.$("#unitsw").onclick = (e) => { const b = e.target.closest("[data-u]"); if (b) setUnit(b.dataset.u); };
    F.$("#amt").addEventListener("input", (e) => { e.target.value = e.target.value.replace(",", ".").replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"); S.maxRaw = null; S.pAll = null; S.pick = null; renderConv(); queueQuote(); });
    F.$("#quick").onclick = (e) => {
      const b = e.target.closest("[data-q]"); if (!b) return;
      const v = b.dataset.q;
      S.maxRaw = null; S.pAll = null; S.pick = S.mode === "sell" ? Number(v) : null;
      if (S.mode === "buy") {
        if (v === "max") { // paper only: whole paper balance
          const bal = +(S.pacc?.balance ?? 0);
          S.pAll = bal;
          F.$("#amt").value = isUsd() ? bal.toFixed(2) : S.solUsd ? fmtIn(bal / S.solUsd) : "";
        } else F.$("#amt").value = v;
      } else {
        const p = Number(v);
        if (S.paper) {
          const held = pHeld();
          if (!held) return F.toast("Nothing to sell", `You don't hold $${F.esc(S.coin.symbol)} in paper mode`, "warn");
          const tk = p === 100 ? held : held * p / 100;
          if (p === 100) S.pAll = held;
          F.$("#amt").value = isUsd() ? (tk * livePx()).toFixed(2) : fmtIn(tk);
        } else {
          if (!S.bal?.amount) return F.toast("No balance", `You don't hold any $${F.esc(S.coin.symbol)}`, "warn");
          const tk = p === 100 ? S.bal.amount : S.bal.amount * p / 100;
          S.maxRaw = p === 100 ? S.bal.raw : ((BigInt(S.bal.raw) * BigInt(p)) / 100n).toString();
          F.$("#amt").value = isUsd() ? (tk * livePx()).toFixed(2) : fmtIn(tk);
        }
      }
      renderConv(); queueQuote(0);
    };
    F.$("#slip").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) setSlip(Number(b.dataset.s)); };
    F.$("#slipc").onchange = (e) => { const v = parseFloat(e.target.value); if (v > 0 && v <= 50) setSlip(Math.round(v * 100)); };
    F.$("#go").onclick = () => (S.paper ? paperExecute() : execute());
    setSlip(S.slip); updateTradeLabels();
  }
  function setSlip(v) {
    S.slip = v; F.store.set("slip", v);
    F.$("#slipLbl").textContent = v / 100 + "%";
    F.$$("#slip [data-s]").forEach((b) => b.classList.toggle("active", Number(b.dataset.s) === v));
    queueQuote();
  }
  function clearAmt() { S.quote = null; S.quoteErr = null; S.maxRaw = null; S.pAll = null; S.pick = null; const a = F.$("#amt"); if (a) a.value = ""; }
  function setMode(m) {
    S.mode = m; clearAmt();
    F.$$(".bs button").forEach((b) => b.classList.toggle("active", b.dataset.m === m));
    updateTradeLabels(); renderQuote();
  }
  function setUnit(u) {
    const a = F.$("#amt"), cur = parseFloat(a?.value || "");
    const before = cur > 0 ? amountIn() : null;
    S.unit[S.mode] = u; F.store.set(S.mode === "buy" ? "unitBuy" : "unitSell", u);
    // keep the same trade size, just shown in the other unit
    if (before) {
      if (S.mode === "buy") a.value = u === "usd" ? (before.usd != null ? before.usd.toFixed(2) : "") : before.sol != null ? fmtIn(before.sol) : "";
      else a.value = u === "usd" ? (before.usd != null ? before.usd.toFixed(2) : "") : before.tokens != null ? fmtIn(before.tokens) : "";
    }
    updateTradeLabels(); renderConv();
  }
  function setPaper(on) {
    S.paper = !!on;
    if (S.paper && S.unit.buy === "sol") { S.unit.buy = "usd"; } // practice money is dollars
    clearAmt(); clearTimeout(qTimer); clearInterval(qRefresh);
    updateTradeLabels(); renderQuote(); renderPos();
    if (S.paper) loadPaper();
  }
  async function loadPaper() {
    if (!S.paper || !F.auth?.profile || !F.paper) { updateTradeLabels(); renderPos(); return; }
    try { S.pacc = await F.paper.me(); } catch { S.pacc = S.pacc || { balance: F.paper.START, positions: [] }; }
    updateTradeLabels(); renderPos();
  }

  /* what the typed amount is worth in SOL, USD and coins */
  function amountIn() {
    const v = parseFloat(F.$("#amt")?.value || "");
    if (!(v > 0)) return null;
    const px = livePx(), su = S.solUsd;
    if (S.mode === "buy") {
      if (isUsd()) return { usd: v, sol: su ? v / su : null, tokens: px ? v / px : null };
      return { sol: v, usd: su ? v * su : null, tokens: su && px ? (v * su) / px : null };
    }
    if (isUsd()) return { usd: v, tokens: px ? v / px : null, sol: su ? v / su : null };
    return { tokens: v, usd: px ? v * px : null, sol: px && su ? (v * px) / su : null };
  }
  function renderConv() {
    const el = F.$("#conv"); if (!el) return;
    const a = amountIn(), sym = F.esc(S.coin?.symbol || "");
    if (!a) { el.textContent = ""; return; }
    let t;
    if (S.mode === "buy") t = isUsd() ? (S.paper ? `≈ ${F.num(a.tokens, 4)} ${sym}` : `≈ ${a.sol != null ? a.sol.toFixed(4) : "…"} SOL`) : `≈ ${F.money(a.usd)}`;
    else t = isUsd() ? `≈ ${F.num(a.tokens, 4)} ${sym}` : `≈ ${F.money(a.usd)}`;
    el.innerHTML = t;
  }

  function renderBal() {
    const c = S.coin; if (!c || !F.$("#balVal")) return;
    const buy = S.mode === "buy", paper = S.paper, signed = !!F.auth?.profile, px = livePx();
    if (paper) {
      F.$("#balLabel").textContent = buy ? "Paper cash" : `Paper ${c.symbol}`;
      const held = pHeld();
      F.$("#balVal").innerHTML = !signed ? "—" : !S.pacc ? "…" : buy ? F.money(+S.pacc.balance) : `${F.num(held)} ${F.esc(c.symbol)}${held && px ? ` <span class="muted">· ${F.money(held * px)}</span>` : ""}`;
    } else {
      F.$("#balLabel").textContent = buy ? "SOL balance" : `${c.symbol} balance`;
      F.$("#balVal").innerHTML = !F.wallet.connected ? "—" : buy
        ? (S.sol != null ? `${S.sol.toFixed(4)} SOL${S.solUsd ? ` <span class="muted">· ${F.money(S.sol * S.solUsd)}</span>` : ""}` : "…")
        : S.bal ? `${F.num(S.bal.amount)} ${F.esc(c.symbol)}${S.bal.amount && px ? ` <span class="muted">· ${F.money(S.bal.amount * px)}</span>` : ""}` : "…";
    }
  }

  /* live price ticks: keep every number in the trade box and position box current */
  let liveRaf = 0, liveAt = 0;
  function liveTrade() {
    if (liveRaf) return;
    const wait = Math.max(0, 400 - (Date.now() - liveAt));
    liveRaf = setTimeout(() => {
      liveRaf = 0; liveAt = Date.now();
      if (!S.coin || !F.$("#amt")) return;
      // a % pick on sell shown in USD: keep the dollar amount in step with the price
      if (S.mode === "sell" && S.pick && isUsd()) {
        const held = S.paper ? pHeld() : S.bal?.amount || 0, tk = S.pick === 100 ? held : (held * S.pick) / 100, px = livePx();
        if (tk > 0 && px) F.$("#amt").value = (tk * px).toFixed(2);
      }
      renderBal(); renderConv();
      if (S.paper) { renderQuote(); if (!F.$("#pp-reset")?.dataset.sure) renderPaperPos(); }
      else { if (S.quote) renderQuote(); posLive(); }
    }, wait);
  }
  function posLive() {
    const el = F.$("#pos"); if (!el || !S.bal || !F.wallet.connected) return;
    const v = el.querySelector("[data-posval]"); if (v) v.textContent = F.usd(S.bal.amount * (livePx() || 0));
  }

  function updateTradeLabels() {
    const c = S.coin; if (!c || !F.$("#unitsw")) return;
    const buy = S.mode === "buy", paper = S.paper, signed = !!F.auth?.profile;
    const tp = F.$("#trade");
    tp.classList.toggle("paper-on", paper);
    F.$("#slipbox").hidden = paper; F.$("#tnote-live").hidden = paper; F.$("#tnote-paper").hidden = !paper;
    // unit switch
    const coinU = buy ? { k: "sol", img: F.SOL_ICON, t: "SOL" } : { k: "coin", img: F.img(c.image, c.mint), t: F.esc(c.symbol) };
    F.$("#unitsw").innerHTML = `<button data-u="${coinU.k}" class="${unitNow() === coinU.k ? "on" : ""}" aria-pressed="${unitNow() === coinU.k}"><img src="${coinU.img}" alt="">${coinU.t}</button><button data-u="usd" class="${isUsd() ? "on" : ""}" aria-pressed="${isUsd()}">USD</button>`;
    // quick picks
    let q;
    if (!buy) q = [25, 50, 75, 100].map((v) => `<button data-q="${v}">${v === 100 ? "Max" : v + "%"}</button>`).join("");
    else if (paper) q = (isUsd() ? PAPER_QUICK.map((v) => `<button data-q="${v}">$${v}</button>`) : [0.05, 0.1, 0.25].map((v) => `<button data-q="${v}">${v} SOL</button>`)).join("") + `<button data-q="max">Max</button>`;
    else q = (isUsd() ? LIVE_USD_QUICK.map((v) => `<button data-q="${v}">$${v}</button>`) : CFG.quickBuys.map((v) => `<button data-q="${v}">${v} SOL</button>`)).join("");
    F.$("#quick").innerHTML = q;
    renderBal();
    // main button
    const go = F.$("#go");
    go.className = "btn " + (buy ? "btn-buy" : "btn-danger");
    if (paper) go.textContent = !signed ? "Sign in to paper trade" : `Paper ${buy ? "buy" : "sell"} $${c.symbol}`;
    else go.textContent = !F.wallet.connected ? "Connect wallet" : `${buy ? "Buy" : "Sell"} $${c.symbol}`;
    go.disabled = false;
    renderConv();
  }

  let qTimer, qSeq = 0, qRefresh;
  const toRaw = (n, dec) => {
    if (!(n > 0)) return null;
    const s = n.toFixed(Math.min(dec, 20));
    const [i, f = ""] = s.split(".");
    return (BigInt(i || "0") * 10n ** BigInt(dec) + BigInt((f + "0".repeat(dec)).slice(0, dec) || "0")).toString();
  };
  function amountRaw() {
    const a = amountIn(); if (!a) return null;
    if (S.mode === "sell" && S.maxRaw) return S.maxRaw;
    if (S.mode === "buy") return a.sol != null ? toRaw(a.sol, 9) : null;
    if (a.tokens == null) return null;
    let raw = toRaw(a.tokens, S.decimals ?? 6);
    if (raw && S.bal?.raw && BigInt(raw) > BigInt(S.bal.raw) && isUsd()) raw = S.bal.raw; // typed $ a hair over the holding
    return raw;
  }
  function queueQuote(delay = 400) {
    clearTimeout(qTimer); clearInterval(qRefresh);
    if (S.paper) { renderQuote(); return; }
    qTimer = setTimeout(getQuote, delay);
  }
  async function getQuote() {
    if (S.paper) return;
    if (S.mode === "sell" && S.decimals == null) await loadInfo();
    const raw = amountRaw();
    if (!raw || raw === "0") { S.quote = null; S.quoteErr = isUsd() && amountIn() && !S.solUsd ? "SOL price unavailable, switch to SOL." : null; renderQuote(); return; }
    const seq = ++qSeq;
    S.quoting = true; renderQuote();
    try {
      const q = S.mode === "buy" ? await F.jup.quote(F.SOL, mint, raw, S.slip) : await F.jup.quote(mint, F.SOL, raw, S.slip);
      if (seq !== qSeq) return;
      S.quote = q; S.quoteErr = null;
    } catch (e) {
      if (seq !== qSeq) return;
      S.quote = null;
      S.quoteErr = /route|liquidity|COULD_NOT_FIND/i.test(e.message) ? "No route found for this trade — the coin may have too little liquidity." : e.message;
    }
    S.quoting = false; renderQuote();
    clearInterval(qRefresh);
    qRefresh = setInterval(() => { if (!document.hidden && !S.sending && !S.paper) getQuote(); }, 15000);
  }
  function renderQuote() {
    const el = F.$("#qinfo"); if (!el) return;
    const c = S.coin;
    if (S.paper) {
      const a = amountIn(); if (!a || !c) { el.innerHTML = ""; return; }
      const px = livePx();
      el.innerHTML = S.mode === "buy"
        ? `<div class="trade-row"><span>You get ≈</span><b>${F.num(a.usd != null && px ? a.usd / px : null, 4)} ${F.esc(c.symbol)}</b></div><div class="trade-row"><span>Live price</span><b>${F.price(px)}</b></div>`
        : `<div class="trade-row"><span>You get ≈</span><b>${F.money(a.usd)}</b></div><div class="trade-row"><span>Live price</span><b>${F.price(px)}</b></div>`;
      return;
    }
    if (S.quoteErr) { el.innerHTML = `<p class="down" style="font-size:13px;margin:6px 0">${F.esc(S.quoteErr)}</p>`; return; }
    if (!S.quote) { el.innerHTML = S.quoting ? `<p class="muted" style="font-size:13px">Finding best price…</p>` : ""; return; }
    const q = S.quote, buy = S.mode === "buy";
    const outDec = buy ? S.decimals ?? 6 : 9;
    const out = Number(q.outAmount) / 10 ** outDec, min = Number(q.otherAmountThreshold) / 10 ** outDec;
    const usdOf = (n) => { const v = buy ? n * livePx() : S.solUsd ? n * S.solUsd : null; return v ? ` <span class="muted">· ${F.money(v)}</span>` : ""; };
    const impact = Number(q.priceImpactPct) * 100;
    const route = [...new Set((q.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean))].join(" → ");
    const sym = buy ? c.symbol : "SOL";
    el.innerHTML = `
      <div class="trade-row"><span>You receive ≈</span><b>${F.num(out, 4)} ${F.esc(sym)}${usdOf(out)}</b></div>
      <div class="trade-row"><span>Minimum received</span><b>${F.num(min, 4)} ${F.esc(sym)}</b></div>
      <div class="trade-row"><span>Price impact</span><b class="${impact > 5 ? "down" : ""}">${impact < 0.01 ? "<0.01" : impact.toFixed(2)}%</b></div>
      ${Number(q.platformFee?.feeBps) > 0 ? `<div class="trade-row"><span>${F.esc(CFG.siteName)} fee (${Number(q.platformFee.feeBps) / 100}%)</span><b>≈ ${F.num(((buy ? Number(q.inAmount) : Number(q.outAmount)) / 1e9) * Number(q.platformFee.feeBps) / 1e4, 5)} SOL</b></div>` : ""}
      ${route ? `<div class="trade-row"><span>Route</span><b style="max-width:200px;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${F.esc(route)}</b></div>` : ""}
      ${impact > 10 ? `<p class="down" style="font-size:12px;margin:4px 0">${F.ic("warn")} High price impact — you'll lose a large part of this trade to slippage.</p>` : ""}`;
  }

  async function paperExecute() {
    if (!F.auth?.profile) return F.auth?.signIn ? F.auth.signIn() : F.toast("Sign in first", "", "warn");
    if (S.sending) return;
    const a = amountIn(); if (!a) return F.toast("Enter an amount", "", "warn");
    const buy = S.mode === "buy", go = F.$("#go");
    let usd = null, tokens = null;
    if (buy) {
      usd = S.pAll != null ? S.pAll : a.usd;
      if (usd == null) return F.toast("SOL price unavailable", "Switch the amount to USD.", "warn");
      if (S.pacc && usd > +S.pacc.balance + 0.005) return F.toast("Not enough paper cash", `You have ${F.money(+S.pacc.balance)}.`, "warn");
      usd = Math.min(usd, S.pacc ? +S.pacc.balance : usd);
    } else {
      tokens = S.pAll != null ? S.pAll : a.tokens;
      if (!(tokens > 0)) return F.toast("Enter an amount", "", "warn");
      if (tokens > pHeld() * 1.001) return F.toast("Not enough paper coins", `You hold ${F.num(pHeld())} $${F.esc(S.coin.symbol)}.`, "warn");
    }
    S.sending = true; go.disabled = true; go.textContent = "Filling…";
    try {
      const r = await F.paper.trade(mint, buy ? "buy" : "sell", { usd, tokens, symbol: S.coin.symbol });
      F.toast(buy ? `Paper bought $${F.esc(r.symbol || S.coin.symbol)}` : `Paper sold $${F.esc(r.symbol || S.coin.symbol)}`,
        `${F.num(+r.tokens)} for ${F.money(+r.usd)} at ${F.price(+r.price_usd)}. Paper cash ${F.money(+r.balance)}${buy ? "" : ` · <a href="profile?a=${F.auth.profile.wallet}&tab=pnl&pnl=paper">Your trade card</a>`}`);
      clearAmt(); renderQuote();
      await loadPaper();
    } catch (e) { F.toast("Paper trade not done", F.esc(e.message || String(e)), "warn"); }
    finally { S.sending = false; updateTradeLabels(); }
  }

  async function execute() {
    if (!F.wallet.connected) return F.openWalletModal();
    if (S.sending) return;
    if (S.mode === "sell" && S.decimals == null) await loadInfo();
    const raw = amountRaw();
    if (!raw) return F.toast("Enter an amount", isUsd() && amountIn() ? "Couldn't price that in USD right now — switch to SOL or the coin." : "", "warn");
    const buy = S.mode === "buy";
    if (buy && riskGate(execute)) return;
    if (buy && S.sol != null && Number(raw) / 1e9 > S.sol - 0.005) return F.toast("Not enough SOL", "Keep a little SOL (≈0.005) for network fees.", "warn");
    if (!buy && S.bal && BigInt(raw) > BigInt(S.bal.raw || 0)) return F.toast("Not enough tokens", "", "warn");
    const go = F.$("#go");
    S.sending = true; go.disabled = true; go.textContent = "Preparing…";
    try {
      const q = buy ? await F.jup.quote(F.SOL, mint, raw, S.slip) : await F.jup.quote(mint, F.SOL, raw, S.slip);
      S.quote = q; renderQuote();
      const { swapTransaction } = await F.jup.swapTx(q, F.wallet.pubkey);
      go.textContent = "Confirm in wallet…";
      const sig = await F.wallet.sendBase64Tx(swapTransaction);
      go.textContent = "Confirming…";
      const t = F.toast("Transaction sent", `<a href="${F.solscanTx(sig)}" target="_blank" rel="noopener">View on Solscan</a>`);
      const res = await F.wallet.confirm(sig);
      t.remove();
      if (res.ok !== false && F.logTrade) F.logTrade({ mint, symbol: S.coin.symbol, side: buy ? "buy" : "sell", sol: buy ? Number(q.inAmount) / 1e9 : Number(q.outAmount) / 1e9, signature: sig });
      if (res.ok === true) F.toast(`${buy ? "Bought" : "Sold"} $${S.coin.symbol}`, `<a href="${F.solscanTx(sig)}" target="_blank" rel="noopener">View transaction</a>${!buy && F.auth?.profile ? ` · <a href="profile?a=${F.auth.profile.wallet}&tab=pnl&pnl=real">Your trade card</a>` : ""}`);
      else if (res.ok === false) F.toast("Transaction failed", `Usually caused by price moving past your slippage. <a href="${F.solscanTx(sig)}" target="_blank" rel="noopener">Details</a>`, "err");
      else F.toast("Transaction submitted", `Couldn't confirm yet — check <a href="${F.solscanTx(sig)}" target="_blank" rel="noopener">Solscan</a>.`, "warn");
      clearAmt(); renderQuote(); renderConv();
      setTimeout(loadBalances, 1500); setTimeout(loadTrades, 3000);
    } catch (e) {
      F.toast("Trade not completed", F.esc(e.message || String(e)), "err");
    } finally {
      S.sending = false; updateTradeLabels();
    }
  }

  async function loadBalances() {
    if (!F.wallet.connected) { S.sol = null; S.bal = null; renderPos(); updateTradeLabels(); return; }
    try {
      const { sol, tokens } = await F.tokenBalances(F.wallet.pubkey);
      S.sol = sol;
      S.bal = tokens.find((t) => t.mint === mint) || { mint, amount: 0, raw: "0" };
      if (S.bal.decimals != null && S.decimals == null) S.decimals = S.bal.decimals;
    } catch (e) {
      S.sol = null; S.bal = null;
    }
    updateTradeLabels(); renderPos();
  }
  function renderPos() {
    const el = F.$("#pos"), c = S.coin;
    if (S.paper) return renderPaperPos();
    if (!F.wallet.connected) { el.innerHTML = `<h3>Your position</h3><p class="muted" style="margin:0">Connect your wallet to see your balance.</p>`; return; }
    if (!S.bal) { el.innerHTML = `<h3>Your position</h3><p class="muted" style="margin:0">Loading…</p>`; return; }
    const val = S.bal.amount * (livePx() || 0);
    el.innerHTML = `<h3>Your position</h3>
      <div class="trade-row"><span>Holding</span><b>${F.num(S.bal.amount)} ${F.esc(c?.symbol || "")}</b></div>
      <div class="trade-row"><span>Value</span><b data-posval>${F.usd(val)}</b></div>
      <div class="trade-row"><span>SOL balance</span><b>${S.sol != null ? S.sol.toFixed(4) : "—"} SOL${S.sol != null && S.solUsd ? ` <span class="muted">· ${F.money(S.sol * S.solUsd)}</span>` : ""}</b></div>
      <div id="pospnl"></div>`;
    renderPosPnl();
  }
  function renderPaperPos() {
    const el = F.$("#pos"), c = S.coin || {};
    if (!F.auth?.profile) { el.innerHTML = `<h3>${F.ic("sparkle")} Paper position</h3><p class="muted" style="margin:0 0 10px">Sign in to practise with $100 of paper money.</p><button class="btn btn-ghost" style="width:100%" id="pp-in">Sign in</button>`; F.$("#pp-in").onclick = () => F.auth?.signIn?.(); return; }
    if (!S.pacc) { el.innerHTML = `<h3>${F.ic("sparkle")} Paper position</h3><p class="muted" style="margin:0">Loading…</p>`; return; }
    const p = pPos(), held = pHeld(), px = livePx();
    const avg = p && +p.buy_tokens > 0 ? +p.buy_usd / +p.buy_tokens : 0;
    const val = held * px, unreal = held > 0 && px ? val - avg * held : 0;
    const realized = p && +p.sell_tokens > 0 ? +p.sell_usd - +p.sell_tokens * avg : 0;
    const total = unreal + realized, spent = p ? +p.buy_usd : 0, pct = spent ? (total / spent) * 100 : 0;
    el.innerHTML = `<h3>${F.ic("sparkle")} Paper position</h3>
      ${p ? `<div class="trade-row"><span>Holding</span><b>${F.num(held)} ${F.esc(c.symbol || "")}</b></div>
      <div class="trade-row"><span>Value</span><b>${F.money(val)}</b></div>
      <div class="trade-row"><span>Profit / loss</span><b class="${total >= 0 ? "up" : "down"}">${total >= 0 ? "+" : ""}${F.money(total)} <span style="font-weight:500">(${F.fmtPct(pct)})</span></b></div>`
        : `<p class="muted" style="margin:0 0 6px;font-size:13px">No paper trades on $${F.esc(c.symbol || "")} yet.</p>`}
      <div class="trade-row"><span>Paper cash</span><b>${F.money(+S.pacc.balance)}</b></div>
      <div class="pp-foot"><a href="leaderboard?tab=paper">Paper leaderboard</a><button class="linkish" id="pp-reset">Reset to $100</button></div>`;
    F.$("#pp-reset").onclick = async (e) => {
      const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to reset"; return; }
      try { await F.paper.reset(); F.toast("Paper account reset", "You have $100 of paper money again."); loadPaper(); } catch (er) { F.toast("Couldn't reset", F.esc(er.message), "warn"); }
    };
  }
  /* PnL for this coin from verified FLOW trades */
  let posPnl = null, posPnlAt = 0;
  async function renderPosPnl(force) {
    const box = F.$("#pospnl"); if (!box || !F.pnl || !F.auth?.profile) return;
    if (force || !posPnl || Date.now() - posPnlAt > 60000) {
      posPnlAt = Date.now();
      try { const hold = new Map([[mint, S.bal?.amount || 0]]); posPnl = (await F.pnl(F.auth.profile.id, hold)).find((r) => r.mint === mint) || null; } catch { posPnl = null; }
    }
    const b = F.$("#pospnl"); if (!b) return;
    if (!posPnl) { b.innerHTML = ""; return; }
    const r = posPnl, up = r.total >= 0;
    b.innerHTML = `<div class="trade-row"><span>Bought / sold on ${F.esc(CFG.siteName)}</span><b>${r.bs.toFixed(3)} / ${r.ss.toFixed(3)} SOL</b></div>
      <div class="trade-row"><span>Profit / loss</span><b class="${up ? "up" : "down"}">${F.fmtSol(r.total)} <span style="font-weight:500">(${F.fmtPct(r.pct)})</span></b></div>
      <div class="pp-btns"><button class="btn btn-ghost btn-sm" id="pnlshare">${F.icons.share}Share card</button><button class="btn btn-ghost btn-sm" id="pnlclip">${F.ic("rocket")}Make clip</button></div>`;
    F.$("#pnlclip").onclick = async () => {
      const { data: tt } = await F.sb.from("trades").select("created_at").eq("user_id", F.auth.profile.id).eq("mint", mint).eq("verified", true).order("created_at").limit(500);
      const ts = (tt || []).map((x) => Date.parse(x.created_at));
      F.makeClip({ coin: S.coin, from: ts.length ? ts[0] : Date.now() - 864e5, to: ts.length && !(S.bal?.amount > 0) ? ts[ts.length - 1] : Date.now(), pct: r.pct, profitSol: r.total, label: "MY TRADE", user: F.shareUser() }); };
    F.$("#pnlshare").onclick = () => F.openShare({
      tag: "MY TRADE", big: F.fmtPct(r.pct), up,
      line1: `${F.fmtSol(r.total)} on $${S.coin.symbol}`, line2: `Bought ${r.bs.toFixed(3)} SOL · ${r.ss ? `sold ${r.ss.toFixed(3)} SOL` : "still holding"}`,
      coin: { image: S.coin.image, symbol: S.coin.symbol, name: S.coin.name }, user: F.shareUser(),
      url: location.href.split("#")[0], text: `${F.fmtPct(r.pct)} on $${S.coin.symbol} on FLOW`,
    });
  }
  document.addEventListener("flow:trade", () => setTimeout(() => renderPosPnl(true), 500));
  document.addEventListener("flow:wallet", loadBalances);
  document.addEventListener("flow:auth", () => { if (S.paper) loadPaper(); else updateTradeLabels(); });
  document.addEventListener("flow:papermode", (e) => { if (!!e.detail !== S.paper) setPaper(!!e.detail); });

  /* mobile buy/sell bar */
  const mbar = F.h(`<div class="mbar"><button class="btn btn-buy" data-mb="buy">Buy</button><button class="btn btn-danger" data-mb="sell">Sell</button></div>`);
  mbar.onclick = (e) => { const b = e.target.closest("[data-mb]"); if (!b) return; setMode(b.dataset.mb); F.$("#trade").scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => F.$("#amt").focus({ preventScroll: true }), 400); };
  document.body.appendChild(mbar); document.body.classList.add("has-mbar");

  /* ---------------- boot ---------------- */
  (async () => {
    const knownPool = F.pairOf && F.pairOf(mint);
    if (knownPool) { const [tf, agg] = TF[S.tf]; F.gecko.ohlcv(knownPool, tf, agg, 1000).catch(() => {}); }
    await loadCoin();
    loadChart(true); loadTrades(); loadInfo(); loadBalances(); renderPos();
    refreshSol().then(() => { updateTradeLabels(); renderPos(); });
    if (S.paper) loadPaper();
    if (F.mountRoom) F.mountRoom(F.$("#room"), mint, S.coin?.symbol);
    F.$$("#subtabs button").forEach((x) => x.classList.toggle("active", x.dataset.t === S.tab));
    if (S.tab === "comments") renderComments(); else renderTrades();
    if (F.coinThreadCount) F.coinThreadCount(mint).then((n) => { const e = F.$("#ccount"); if (e && n) e.textContent = n > 999 ? "999+" : n; });
  })();
  setInterval(() => { if (!document.hidden) { loadCoin(); if (S.paper) renderPaperPos(); } }, 12000);
  setInterval(() => { if (!document.hidden) refreshSol(); }, 60000);
  setInterval(() => { if (!document.hidden && Date.now() - (S.chartAt || 0) > (feed.ok ? 60000 : 15000)) loadChart(false); }, 5000);
  setInterval(() => { if (!document.hidden && S.tab === "trades") loadTrades(); }, 20000);
})();
