/* FLOW extras 3: paper mode ($100 practice money), live trade feed, chart clips. */
(function () {
  const F = window.FLOW;
  if (!F) return;
  const me = () => F.auth?.profile;
  const err = (e) => F.toast("Couldn't do that", F.esc(e?.message || String(e)), "warn");
  const PROF = "user:profiles(id,wallet,name,avatar_url)";
  const solTxt = (v, d = 3) => (v == null || isNaN(v) ? "—" : `${(+v).toFixed(Math.abs(v) < 1 ? Math.min(4, d + 1) : d)} SOL`);

  /* =====================================================================
     PAPER MODE — the coin page trade box switches into it (coin.js).
     Balance is in USD, every member starts with $100, prices are read by the server.
     ===================================================================== */
  F.paper = {
    START: 100,
    on: () => !!F.store.get("paperMode", false),
    set: (v) => { F.store.set("paperMode", !!v); document.dispatchEvent(new CustomEvent("flow:papermode", { detail: !!v })); },
    me: async () => { const { data, error } = await F.sb.rpc("paper_me", {}); if (error) throw error; return data; },
    trade: async (mint, side, { usd = null, tokens = null, symbol = null } = {}) => {
      const { data, error } = await F.sb.rpc("paper_trade", { m: mint, side, usd, tokens, sym: symbol });
      if (error) throw error;
      document.dispatchEvent(new CustomEvent("flow:paper", { detail: data }));
      return data;
    },
    reset: async () => { const { error } = await F.sb.rpc("paper_reset"); if (error) throw error; document.dispatchEvent(new CustomEvent("flow:paper")); },
  };
  const money = (v) => (v == null || isNaN(v) ? "—" : (v < 0 ? "-$" : "$") + Math.abs(+v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  F.money = money;

  // paper leaderboard (leaderboard.js)
  F.renderPaperBoard = async (body, setSub) => {
    setSub && setSub("Best paper traders: realized profit from $100 of practice money at live prices. Reset any time to start over.");
    body.innerHTML = `<div class="skeleton" style="height:300px"></div>`;
    if (!F.sb) { body.innerHTML = `<div class="empty-state"><b>Paper trading is offline</b>Try again in a minute.</div>`; return; }
    const { data, error } = await F.sb.rpc("paper_board", { lim: 50 });
    if (error) { body.innerHTML = `<div class="empty-state"><b>Couldn't load</b>${F.esc(error.message)}</div>`; return; }
    const rows = data || [];
    if (!rows.length) { body.innerHTML = `<div class="empty-state"><b>No paper traders yet</b>Open any coin, switch on Paper mode in the trade box and practise with $100.</div>`; return; }
    const ids = rows.map((r) => r.user_id);
    const { data: ps } = await F.sb.from("profiles").select("id,wallet,name,avatar_url").in("id", ids);
    const P = new Map((ps || []).map((p) => [p.id, p]));
    body.innerHTML = `<div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>Member</th><th class="num">Profit</th><th class="num">Paper cash</th><th class="num">Volume</th><th class="num">Trades</th><th class="num">Winning coins</th></tr></thead><tbody>
      ${rows.map((r, i) => { const p = P.get(r.user_id) || {}; return `<tr data-href="profile.html?a=${F.esc(p.wallet || "")}" style="cursor:pointer"><td class="rank-num">${F.medal ? F.medal(i) : i + 1}</td>
        <td><div class="coin-cell"><img src="${F.avatarOf(p)}" alt="" style="border-radius:50%"><span>${F.displayName(p)} ${F.founderBadge(p.wallet, true)}</span></div></td>
        <td class="num"><b class="${r.pnl >= 0 ? "up" : "down"}">${r.pnl >= 0 ? "+" : ""}${money(+r.pnl)}</b></td><td class="num">${money(+r.balance)}</td>
        <td class="num">${money(+r.volume)}</td><td class="num">${r.trades}</td><td class="num">${r.wins}/${r.coins}</td></tr>`; }).join("")}
      </tbody></table></div><p class="note">Paper trades use real live prices, read by the server. Profit counts sold coins at the average buy price since each member's last reset.</p>`;
    body.onclick = (e) => { const tr = e.target.closest("tr[data-href]"); if (tr) location.href = tr.dataset.href; };
  };


  /* =====================================================================
     TRADE CARDS — one card per coin you've sold (all or part of), real or paper.
     Kept on the member's profile (PnL tab), never pops up after a trade.
     Background: random FLOW picture per card, a picked FLOW picture, or the
     member's own picture / GIF (profiles.card_bg).
     ===================================================================== */
  const CARD_BGS = [1, 2, 3, 4, 5, 6].map((i) => `assets/img/cards/bg${i}.jpg`);
  F.CARD_BGS = CARD_BGS;
  const hashOf = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // which background a card shows. shuffle = extra offset from the "Shuffle" button
  F.cardBg = (owner, key, shuffle = 0) => {
    const v = owner?.card_bg;
    if (v && /^https:\/\//.test(v)) return v;
    const m = /^preset:(\d)$/.exec(v || "");
    if (m && !shuffle) return CARD_BGS[(+m[1] - 1) % CARD_BGS.length];
    return CARD_BGS[(hashOf(key) + shuffle) % CARD_BGS.length];
  };

  /* build the numbers for a card. kind "real" (SOL amounts) or "paper" (USD amounts) */
  F.cardFromReal = (r, solUsd) => {
    const matched = Math.min(r.st, r.bt), sold = r.st ? r.ss * (matched / r.st) : 0;
    const bought = (matched + r.open) * r.avg, holding = r.open > 0 && r.openVal != null ? r.openVal : 0;
    const c = r.coin || {};
    return { kind: "real", key: "r" + r.mint, mint: r.mint, symbol: c.symbol || r.symbol || "COIN", name: c.name || "", image: c.image, base: "sol", solUsd,
      bought, sold, holding, profit: sold + holding - bought, closed: !(r.open > 0) };
  };
  F.cardFromPaper = (p, priceUsd) => {
    const held = Math.max(0, +p.held || 0), bought = +p.buy_usd || 0, sold = +p.sell_usd || 0;
    const holding = held > 0 && priceUsd ? held * priceUsd : 0;
    return { kind: "paper", key: "p" + p.mint, mint: p.mint, symbol: p.coin?.symbol || p.symbol || "COIN", name: p.coin?.name || "", image: p.coin?.image || p.image, base: "usd",
      bought, sold, holding, profit: sold + holding - bought, closed: held <= 0 || holding < 0.01 };
  };
  const cardMoney = (d, v, unit) => {
    if (unit === "sol" && d.base === "sol") { const a = Math.abs(v); return `${v < 0 ? "-" : ""}${a >= 100 ? a.toFixed(1) : a >= 0.01 || a === 0 ? a.toFixed(3) : a.toFixed(5)} SOL`; }
    const usd = d.base === "sol" ? (d.solUsd ? v * d.solUsd : null) : v;
    return usd == null ? "—" : F.money(usd);
  };
  const signed = (s, v) => (v > 0 ? "+" + s : v < 0 ? s.replace(/^-?/, "-") : s);
  const pctOf = (d) => (d.bought > 0 ? (d.profit / d.bought) * 100 : 0);
  const pctTxt = (d) => { const v = pctOf(d); return `${v >= 0 ? "+" : "-"}${Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`; };
  const cardRows = (d, unit) => [
    ["BOUGHT", cardMoney(d, d.bought, unit)],
    ["SOLD", cardMoney(d, d.sold, unit)],
    ...(d.holding > 0.000001 ? [["HOLDING", cardMoney(d, d.holding, unit)]] : []),
    ["PROFIT", signed(cardMoney(d, d.profit, unit), d.profit), d.profit >= 0 ? "up" : "down"],
  ];

  /* the card as HTML (thumbnails + preview; GIF backgrounds move here) */
  F.cardHtml = (d, o = {}) => {
    const unit = o.unit || "usd", up = d.profit >= 0, sym = F.esc(String(d.symbol).toUpperCase().slice(0, 14));
    return `<div class="tcard ${o.thumb ? "thumb" : ""}">
      <img class="tc-bg" src="${F.esc(o.bg)}" alt="" crossorigin="anonymous" loading="lazy">
      <div class="tc-shade"></div>
      <div class="tc-body">
        <div class="tc-sym" style="font-size:${sym.length > 8 ? (80 / sym.length).toFixed(2) : 10}cqw">${sym}</div>
        <div class="tc-chip ${up ? "up" : "down"}"><img src="${F.SOL_ICON}" alt="">${F.esc(signed(cardMoney(d, d.profit, unit), d.profit))}</div>
        <div class="tc-pct">${pctTxt(d)}</div>
        <div class="tc-rows">${cardRows(d, unit).map((r) => `<span>${r[0]}</span><b class="${r[2] || ""}">${F.esc(r[1])}</b>`).join("")}</div>
      </div>
      <div class="tc-foot"><span class="tc-brand"><img src="assets/img/favicon.svg" alt="">${F.esc(F.cfg.siteName)}${d.kind === "paper" ? '<i class="tc-paper">PAPER</i>' : ""}${!d.closed ? '<i class="tc-open">STILL HOLDING</i>' : ""}</span><span class="tc-who">${F.esc(o.who || "")}</span></div>
    </div>`;
  };

  /* the same card drawn on a canvas, 1080 x 1350, for saving / sharing */
  const imgOf = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  F.cardCanvas = async (d, o = {}) => {
    const W = 1080, H = 1350, u = W / 100, unit = o.unit || "usd";
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    try { await document.fonts.load(`400 40px "IBM Plex Sans"`); await document.fonts.load(`700 40px "IBM Plex Sans"`); } catch {}
    const FONT = `"IBM Plex Sans", system-ui, sans-serif`;
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    const [bg, sol, logo] = await Promise.all([imgOf(o.bg), imgOf(F.SOL_ICON), imgOf("assets/img/favicon.svg")]);
    if (bg) { const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight), bw = bg.naturalWidth * s, bh = bg.naturalHeight * s; x.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh); }
    let g = x.createLinearGradient(0, 0, W * 0.75, 0); g.addColorStop(0, "rgba(0,0,0,.72)"); g.addColorStop(0.55, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createLinearGradient(0, H * 0.82, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.75)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const L = 6 * u, up = d.profit >= 0;
    x.textBaseline = "alphabetic"; x.fillStyle = "#fff";
    // symbol
    const sym = String(d.symbol).toUpperCase().slice(0, 14);
    x.font = `400 ${(sym.length > 8 ? 80 / sym.length : 10) * u}px ${FONT}`; x.fillText(sym, L, 47 * u);
    // chip
    const chipTxt = signed(cardMoney(d, d.profit, unit), d.profit);
    x.font = `700 ${3.3 * u}px ${FONT}`;
    const tw = x.measureText(chipTxt).width, ch = 5.4 * u, cw = tw + 7.6 * u, cy = 50 * u;
    x.fillStyle = up ? "#86e8cf" : "#ff9aa9"; x.fillRect(L, cy, cw, ch);
    if (sol) x.drawImage(sol, L + 1.3 * u, cy + 1.35 * u, 2.7 * u, 2.7 * u);
    x.fillStyle = up ? "#062118" : "#2a0710"; x.fillText(chipTxt, L + 5.1 * u, cy + 3.95 * u);
    // percent
    x.fillStyle = "#fff"; x.font = `400 ${6.6 * u}px ${FONT}`; x.fillText(pctTxt(d), L, 66 * u);
    // rows
    let y = 79 * u;
    for (const r of cardRows(d, unit)) {
      x.font = `400 ${3.7 * u}px ${FONT}`; x.fillStyle = "#fff"; x.fillText(r[0], L, y);
      x.fillStyle = r[2] === "up" ? "#5fd08a" : r[2] === "down" ? "#ff6b80" : "#fff"; x.fillText(r[1], 29 * u, y);
      y += 6.6 * u;
    }
    // footer
    const fy = 119 * u;
    if (logo) x.drawImage(logo, L, fy - 3.4 * u, 4 * u, 4 * u);
    x.fillStyle = "#fff"; x.font = `700 ${3.3 * u}px ${FONT}`; x.fillText(F.cfg.siteName, L + 5.2 * u, fy);
    let fx = L + 5.2 * u + x.measureText(F.cfg.siteName).width + 2 * u;
    const tag = (t, col) => { x.font = `700 ${2.2 * u}px ${FONT}`; const w = x.measureText(t).width + 2.4 * u; x.strokeStyle = col; x.lineWidth = 0.25 * u; x.strokeRect(fx, fy - 3 * u, w, 3.8 * u); x.fillStyle = col; x.fillText(t, fx + 1.2 * u, fy - 0.3 * u); fx += w + 1.4 * u; };
    if (d.kind === "paper") tag("PAPER", "#ffb547");
    if (!d.closed) tag("STILL HOLDING", "rgba(255,255,255,.75)");
    if (o.who) { x.font = `500 ${2.9 * u}px ${FONT}`; x.fillStyle = "rgba(255,255,255,.8)"; x.textAlign = "right"; x.fillText(o.who, W - L, fy); x.textAlign = "left"; }
    return cv;
  };

  /* upload the member's own background (picture or GIF) */
  async function uploadCardBg(file) {
    const me = F.auth?.profile; if (!me) throw new Error("Sign in first");
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error("Pick a PNG, JPG, WEBP or GIF");
    let blob = file, ext = "gif";
    if (file.type === "image/gif") { if (file.size > 4 * 1024 * 1024) throw new Error("GIFs can be up to 4 MB"); }
    else { blob = await F.resizeCover(file, 1080, 1350, 0.86); ext = "webp"; }
    const path = `${me.id}/cardbg-${Date.now()}.${ext}`;
    const { error } = await F.sb.storage.from("avatars").upload(path, blob, { contentType: ext === "gif" ? "image/gif" : "image/webp", upsert: false, cacheControl: "31536000" });
    if (error) throw new Error(error.message);
    return F.sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  }
  async function saveCardBg(v) {
    const { data, error } = await F.sb.from("profiles").update({ card_bg: v }).eq("id", F.auth.profile.id).select().single();
    if (error) throw new Error(error.message);
    F.auth.profile = data; F.profiles.remember(data);
    document.dispatchEvent(new CustomEvent("flow:cardbg", { detail: v }));
    return data;
  }

  /* full-size card with controls. owner = profile whose card this is */
  F.openTradeCard = (d, owner) => {
    const mine = !!(F.auth?.profile && owner && F.auth.profile.id === owner.id);
    const who = owner ? "@" + String(owner.name || F.short(owner.wallet)).replace(/\s+/g, "_") : "";
    const S = { unit: "usd", shuffle: 0, owner: { ...owner }, busy: false };
    const m = F.h(`<div class="modal-bg"><div class="modal tcm" role="dialog" aria-label="Trade card">
      <button class="tcm-x" data-x aria-label="Close">×</button>
      <div class="tcm-card" id="tcm-card"></div>
      <div class="tcm-side">
        <h3 style="margin:0 0 2px">$${F.esc(d.symbol)} trade card</h3>
        <p class="muted" style="margin:0 0 14px;font-size:13px">${d.kind === "paper" ? "Paper trade" : "Real trade on " + F.esc(F.cfg.siteName)}${d.closed ? "" : " · still holding part of it"}</p>
        ${d.base === "sol" ? `<div class="tcm-lbl">Show amounts in</div><div class="tf-group tcm-unit" id="tcm-unit"><button data-u="usd">USD</button><button data-u="sol">SOL</button></div>` : ""}
        <div class="tcm-lbl">Background</div>
        <div class="tcm-bgs" id="tcm-bgs"></div>
        ${mine ? `<label class="btn btn-ghost btn-sm tcm-up">Use my own picture or GIF<input type="file" id="tcm-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
          <p class="note" style="margin:6px 0 0">Your choice is used on all your cards, also when others look at them.</p>` : ""}
        <div class="tcm-acts"><button class="btn btn-primary" id="tcm-save">Save image</button>${navigator.share ? `<button class="btn btn-ghost" id="tcm-share">${F.icons.share}Share</button>` : ""}</div>
      </div></div></div>`);
    const close = () => { m.remove(); document.removeEventListener("keydown", esc); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-x]")) close(); });
    document.body.appendChild(m);
    const bgNow = () => F.cardBg(S.owner, d.key, S.shuffle);
    const draw = () => {
      F.$("#tcm-card", m).innerHTML = F.cardHtml(d, { bg: bgNow(), unit: S.unit, who });
      F.$$("#tcm-unit button", m).forEach((b) => b.classList.toggle("active", b.dataset.u === S.unit));
      const v = S.owner.card_bg || "";
      const tiles = [
        `<button data-bg="random" class="tcm-rand ${!v && !S.shuffle ? "on" : ""}" title="${mine ? "A random picture on every card" : "Shuffle"}"><span>${mine ? "Random" : "Shuffle"}</span></button>`,
        ...CARD_BGS.map((src, i) => `<button data-bg="preset:${i + 1}" class="${(S.shuffle ? bgNow() === src : v === "preset:" + (i + 1)) ? "on" : ""}" style="background-image:url('${src}')" aria-label="Background ${i + 1}"></button>`),
        ...(/^https:/.test(v) ? [`<button data-bg="own" class="${S.shuffle ? "" : "on"}" style="background-image:url('${F.esc(v)}')" aria-label="Your picture"></button>`] : []),
      ];
      F.$("#tcm-bgs", m).innerHTML = tiles.join("");
    };
    draw();
    const unitBox = F.$("#tcm-unit", m);
    if (unitBox) unitBox.onclick = (e) => { const b = e.target.closest("[data-u]"); if (b) { S.unit = b.dataset.u; draw(); } };
    F.$("#tcm-bgs", m).onclick = async (e) => {
      const b = e.target.closest("[data-bg]"); if (!b || S.busy) return;
      const v = b.dataset.bg;
      if (!mine) { // visitors can only look: shuffle / preview the FLOW pictures
        if (v === "random") S.shuffle = (S.shuffle + 1) % CARD_BGS.length || 1;
        else if (v.startsWith("preset:")) { const want = CARD_BGS[+v.slice(7) - 1]; for (let k = 1; k <= CARD_BGS.length; k++) if (F.cardBg(S.owner, d.key, k) === want) { S.shuffle = k; break; } }
        else S.shuffle = 0;
        return draw();
      }
      if (v === "own") { S.shuffle = 0; return draw(); }
      S.busy = true;
      try { const p = await saveCardBg(v === "random" ? null : v); S.owner = { ...S.owner, card_bg: p.card_bg }; S.shuffle = 0; draw(); }
      catch (er) { F.toast("Couldn't change background", F.esc(er.message), "warn"); }
      finally { S.busy = false; }
    };
    const file = F.$("#tcm-file", m);
    if (file) file.onchange = async () => {
      const f = file.files[0]; file.value = ""; if (!f) return;
      S.busy = true; const lab = file.closest("label"); lab.classList.add("loading");
      try { const url = await uploadCardBg(f); const p = await saveCardBg(url); S.owner = { ...S.owner, card_bg: p.card_bg }; S.shuffle = 0; draw(); F.toast("Background saved", "All your trade cards use it now."); }
      catch (er) { F.toast("Couldn't upload", F.esc(er.message), "warn"); }
      finally { S.busy = false; lab.classList.remove("loading"); }
    };
    const blobOf = async () => { const cv = await F.cardCanvas(d, { bg: bgNow(), unit: S.unit, who }); return new Promise((r) => cv.toBlob(r, "image/png")); };
    const fname = `${F.cfg.siteName}-${String(d.symbol).replace(/[^A-Za-z0-9]/g, "")}-${d.kind}.png`;
    F.$("#tcm-save", m).onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { const blob = await blobOf(); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      catch (er) { F.toast("Couldn't save the image", F.esc(er.message || "This background can't be saved, pick another one."), "warn"); }
      finally { b.disabled = false; }
    };
    const sh = F.$("#tcm-share", m);
    if (sh) sh.onclick = async () => {
      try { const blob = await blobOf(); const f = new File([blob], fname, { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: `${pctTxt(d)} on $${d.symbol} on ${F.cfg.siteName}` });
        else await navigator.share({ text: `${pctTxt(d)} on $${d.symbol} on ${F.cfg.siteName}`, url: location.origin + location.pathname.replace(/[^/]*$/, "") + "coin.html?c=" + d.mint }); }
      catch {}
    };
  };

  /* gallery of small cards (profile PnL tab) */
  F.cardGallery = (cards, owner) => {
    if (!cards.length) return "";
    const who = owner ? "@" + String(owner.name || F.short(owner.wallet)).replace(/\s+/g, "_") : "";
    return `<div class="tc-gal">${cards.map((d, i) => `<button class="tc-gi" data-card="${i}" aria-label="Open $${F.esc(d.symbol)} trade card">${F.cardHtml(d, { bg: F.cardBg(owner, d.key), unit: "usd", thumb: true, who })}</button>`).join("")}</div>`;
  };

  /* =====================================================================
     LIVE TRADE FEED (home page)
     ===================================================================== */
  F.mountFeed = (el) => {
    if (!el || !F.auth?.enabled || !F.sb) return;
    el.innerHTML = `<div class="feed-h"><span class="live-dot"></span>
        <div class="feed-tabs" role="tablist"><button role="tab" data-ft="flow">Live on ${F.esc(F.cfg.siteName)}</button><button role="tab" data-ft="sol">Live on Solana</button></div>
        <span class="muted feed-sub" id="feed-sub"></span></div>
      <div class="feed-row" id="feed-row"><div class="feed-empty">Waiting for the first trade…</div></div>
      <div class="feed-row" id="feed-sol" hidden><div class="feed-empty">Loading trades from Solana…</div></div>`;
    const row = F.$("#feed-row", el), solRow = F.$("#feed-sol", el), sub = F.$("#feed-sub", el);
    let tab = null, solStarted = false;
    const setTab = (t) => {
      tab = t; F.store.set("feedTab", t);
      F.$$("[data-ft]", el).forEach((b) => { b.classList.toggle("active", b.dataset.ft === t); b.setAttribute("aria-selected", b.dataset.ft === t); });
      row.hidden = t !== "flow"; solRow.hidden = t !== "sol";
      sub.textContent = t === "flow" ? "Verified trades by FLOW members" : "Real trades on the busiest coins right now (about 30s delay)";
      if (t === "sol" && !solStarted) { solStarted = true; startSolana(); }
    };
    F.$(".feed-tabs", el).onclick = (e) => { const b = e.target.closest("[data-ft]"); if (b) setTab(b.dataset.ft); };

    /* ---- Live on Solana: real trades on the most active coins, read from GeckoTerminal ---- */
    function startSolana() {
      let pools = [], i = 0, shown = [], queue = [];
      const seen = new Set(), lastT = new Map();
      const solItem = (t, fresh) => `<a class="feed-it ${fresh ? "fresh" : ""}" href="coin.html?c=${F.esc(t.mint)}">
          ${t.image ? `<img class="fa sq" src="${F.img(t.image, t.mint)}" alt="">` : '<span class="fa sq"></span>'}
          <span class="ft"><span class="fn">$${F.esc(t.symbol)}</span><span class="fd"><span class="${t.kind === "buy" ? "up" : "down"}">${t.kind === "buy" ? "buy" : "sell"}</span> <b class="mono">${t.sol >= 10 ? t.sol.toFixed(1) : t.sol.toFixed(2)} SOL</b></span></span>
          <span class="muted mono fw">${F.esc(F.short(t.trader || "", 4))}</span><span class="muted fdt">${F.ago(t.time)}</span></a>`;
      const drawSol = (fresh) => { solRow.innerHTML = shown.length ? shown.map((t) => solItem(t, t.tx === fresh)).join("") : '<div class="feed-empty">Loading trades from Solana…</div>'; };
      const pick = async () => {
        try {
          const u = await F.loadUniverse();
          pools = u.filter((c) => c.pair && (c.liq || 0) > 15000).sort((a, b) => ((b.txns?.h1?.buys || 0) + (b.txns?.h1?.sells || 0)) - ((a.txns?.h1?.buys || 0) + (a.txns?.h1?.sells || 0))).slice(0, 6);
        } catch {}
      };
      const poll = async () => {
        if (document.hidden || tab !== "sol" || !pools.length) return;
        const c = pools[i++ % pools.length];
        try {
          const list = await F.gecko.trades(c.pair, 5000);
          const since = lastT.get(c.pair) || Date.now() - 90000;
          const fresh = list.filter((t) => t.time > since && t.quoteAmt > 0.02 && !seen.has(t.tx + t.kind)).sort((a, b) => a.time - b.time).slice(-15);
          if (list.length) lastT.set(c.pair, Math.max(since, ...list.map((t) => t.time)));
          fresh.forEach((t) => { seen.add(t.tx + t.kind); queue.push({ ...t, sol: t.quoteAmt, mint: c.mint, symbol: c.symbol, image: c.image }); });
          queue.sort((a, b) => a.time - b.time); if (queue.length > 60) queue = queue.slice(-60);
          if (!shown.length && queue.length) { shown = queue.splice(-8).reverse(); drawSol(); }
        } catch {}
      };
      // release queued trades one by one so the strip keeps moving
      setInterval(() => { if (tab !== "sol" || !queue.length) return; const t = queue.shift(); shown.unshift(t); shown = shown.slice(0, 10); drawSol(t.tx); }, 1400);
      setInterval(() => { if (tab === "sol") drawSol(); }, 15000);
      pick().then(async () => { for (let k = 0; k < Math.min(3, pools.length); k++) await poll(); });
      setInterval(poll, 6000);
      setInterval(pick, 300000);
    }
    let items = [];
    const imgs = new Map();
    const item = (t, fresh) => {
      const p = t.user || {}, buy = t.side === "buy";
      const img = t.image || imgs.get(t.mint)?.image;
      return `<a class="feed-it ${fresh ? "fresh" : ""}" href="coin.html?c=${F.esc(t.mint)}">
        <img class="fa" src="${F.avatarOf(p)}" alt="">
        <span class="ft"><span class="fn">${F.displayName(p)}</span><span class="fd"><span class="${buy ? "up" : "down"}">${buy ? "bought" : "sold"}</span> <b class="mono">${(+t.sol).toFixed(2)} SOL</b> of</span></span>
        <span class="fc">${img ? `<img src="${F.img(img, t.mint)}" alt="">` : ""}<b>$${F.esc(t.symbol || "coin")}</b></span>
<span class="muted fdt">${F.ago(Date.parse(t.created_at))}</span></a>`;
    };
    const draw = (freshId) => { row.innerHTML = items.length ? items.slice(0, 8).map((t) => item(t, t.key === freshId)).join("") : `<div class="feed-empty">No trades yet. Buy a coin on FLOW to show up here.</div>`; };
    const norm = (t) => ({ key: "r" + t.id, id: t.id, mint: t.mint, symbol: t.symbol, side: t.side, sol: +t.sol_amount, created_at: t.created_at, user: t.user });
    const fillImages = async () => { const need = items.filter((t) => !t.image && !imgs.has(t.mint)).map((t) => t.mint); if (!need.length || !F.coinsByMint) return; const m = await F.coinsByMint(need); m.forEach((v, k) => imgs.set(k, v)); draw(); };
    (async () => {
      const r1 = await F.sb.from("trades").select(`id,mint,symbol,side,sol_amount,created_at,${PROF}`).eq("verified", true).order("created_at", { ascending: false }).limit(12);
      items = (r1.data || []).map((t) => norm(t));
      draw(); fillImages();
      const recent = items.filter((t) => Date.now() - Date.parse(t.created_at) < 6 * 3600e3).length;
      setTab(F.store.get("feedTab", null) || (recent >= 3 ? "flow" : "sol"));
    })();
    const add = async (t) => {
      if (!t.verified) return;
      const { data: u } = await F.sb.from("profiles").select("id,wallet,name,avatar_url").eq("id", t.user_id).maybeSingle();
      const n = norm({ ...t, user: u || {} });
      if (items.some((x) => x.key === n.key)) return;
      items.unshift(n); items = items.slice(0, 12); draw(n.key); fillImages();
    };
    F.sb.channel("flow-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "trades" }, (pl) => add(pl.new))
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
      g.fillStyle = "#8cb4ff"; g.font = font(600, 28); g.textAlign = "center"; g.fillText((location.host + location.pathname.replace(/[^/]*$/, "")).replace(/\/$/, ""), W / 2, 1211); g.textAlign = "left";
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
