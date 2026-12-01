/* FLOW lobbies: invite-only groups with live chat, shared coins and members' trades.
   A panel that stays open beside every page. Only the owner invites, by @name; the invited member
   gets a notification with Join / Decline. All rules are enforced in the database (supabase/lobbies.sql). */
(function () {
  const F = window.FLOW;
  if (!F) return;
  const me = () => F.auth?.profile;
  const PROF = "id,wallet,name,avatar_url,cos_frame,cos_name,cos_fx";
  const L = { lobbies: [], invites: [], cur: null, members: [], msgs: [], chan: null, allChan: null, tab: "chat", unread: {}, coinInfo: new Map() };
  const seenKey = (id) => "lobby_seen_" + id;
  const err = (e) => F.toast("Couldn't do that", F.esc(e?.message || String(e)), "warn");

  /* ---------- top bar button ---------- */
  function renderBtn() {
    const slot = F.$("#lobby-slot"); if (!slot) return;
    if (!me()) { slot.innerHTML = ""; return; }
    const n = Object.values(L.unread).reduce((a, b) => a + b, 0) + L.invites.length;
    slot.innerHTML = `<button class="bell lobby-btn ${isOpen() ? "on" : ""}" id="lobby-btn" title="Lobbies" aria-label="Lobbies">${F.ic("users")}${n ? `<span class="bell-badge">${n > 99 ? "99+" : n}</span>` : ""}</button>`;
    F.$("#lobby-btn").onclick = () => (isOpen() ? close() : open());
  }
  const isOpen = () => !!F.$("#lobby-drawer");

  /* ---------- data ---------- */
  async function loadLists() {
    if (!me()) { L.lobbies = []; L.invites = []; return; }
    const [{ data: mine }, { data: inv }] = await Promise.all([
      F.sb.from("lobby_members").select("role, lobby:lobbies(id,name,owner_id,created_at)").eq("user_id", me().id),
      F.sb.from("lobby_invites").select(`id, lobby_id, lobby:lobbies(id,name), inviter:profiles!lobby_invites_inviter_id_fkey(${PROF})`).eq("invitee_id", me().id).eq("status", "pending"),
    ]);
    L.lobbies = (mine || []).filter((x) => x.lobby).map((x) => ({ ...x.lobby, role: x.role }));
    L.invites = (inv || []).filter((x) => x.lobby);
    subscribeAll();
  }
  // one live connection for all my lobbies: unread counts + messages of the open lobby
  function subscribeAll() {
    if (L.allChan) { F.sb.removeChannel(L.allChan); L.allChan = null; }
    if (!me()) return;
    L.allChan = F.sb.channel("flow-lobbies-" + me().id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lobby_messages" }, ({ new: m }) => onMessage(m))
      .on("postgres_changes", { event: "*", schema: "public", table: "lobby_members", filter: `user_id=eq.${me().id}` }, () => loadLists().then(() => { renderBtn(); if (isOpen() && !L.cur) renderList(); }))
      .subscribe();
  }
  async function onMessage(m) {
    if (!L.lobbies.some((l) => l.id === m.lobby_id)) return;
    if (L.cur?.id === m.lobby_id && isOpen()) {
      if (L.msgs.some((x) => x.id === m.id)) return;
      const p = L.members.find((x) => x.id === m.user_id) || (await profileById(m.user_id));
      L.msgs.push({ ...m, user: p });
      if (m.kind === "system") loadMembers().then(() => renderHeadMembers());
      appendMsg(L.msgs[L.msgs.length - 1]);
      F.store.set(seenKey(m.lobby_id), m.id);
    } else if (m.user_id !== me()?.id) {
      L.unread[m.lobby_id] = (L.unread[m.lobby_id] || 0) + 1;
      renderBtn();
      if (isOpen() && !L.cur) renderList();
    }
  }
  const pcache = new Map();
  async function profileById(id) {
    if (!id) return null;
    if (pcache.has(id)) return pcache.get(id);
    const { data } = await F.sb.from("profiles").select(PROF).eq("id", id).maybeSingle();
    pcache.set(id, data); return data;
  }
  async function loadMembers() {
    const { data } = await F.sb.from("lobby_members").select(`role, joined_at, user:profiles!lobby_members_user_id_fkey(${PROF})`).eq("lobby_id", L.cur.id).order("joined_at");
    L.members = (data || []).filter((x) => x.user).map((x) => { pcache.set(x.user.id, x.user); return { ...x.user, role: x.role }; });
  }
  async function loadMessages() {
    const { data } = await F.sb.from("lobby_messages").select(`id, lobby_id, user_id, kind, body, mint, symbol, side, amount, created_at`).eq("lobby_id", L.cur.id).order("id", { ascending: false }).limit(80);
    L.msgs = (data || []).reverse().map((m) => ({ ...m, user: L.members.find((x) => x.id === m.user_id) || pcache.get(m.user_id) || null }));
    const need = [...new Set(L.msgs.filter((m) => !m.user && m.user_id).map((m) => m.user_id))];
    await Promise.all(need.map(profileById));
    L.msgs.forEach((m) => { if (!m.user) m.user = pcache.get(m.user_id) || null; });
    if (L.msgs.length) F.store.set(seenKey(L.cur.id), L.msgs[L.msgs.length - 1].id);
    L.unread[L.cur.id] = 0;
  }
  async function countUnread() {
    await Promise.all(L.lobbies.map(async (l) => {
      const seen = F.store.get(seenKey(l.id), 0);
      const { count } = await F.sb.from("lobby_messages").select("id", { count: "exact", head: true }).eq("lobby_id", l.id).gt("id", seen).neq("user_id", me().id);
      L.unread[l.id] = count || 0;
    }));
    renderBtn();
  }

  /* ---------- drawer ---------- */
  function open(lobbyId) {
    if (!me()) return F.auth?.signIn ? F.auth.signIn() : F.toast("Sign in first", "", "warn");
    if (!isOpen()) {
      const d = F.h(`<aside class="lobby-drawer" id="lobby-drawer" aria-label="Lobbies"><div class="lobby-inner" id="lobby-inner"></div></aside>`);
      document.body.appendChild(d); document.body.classList.add("lobby-open");
    }
    F.store.set("lobbyOpen", true);
    renderBtn();
    const id = lobbyId || F.store.get("lobbyCur", null);
    if (id && L.lobbies.some((l) => l.id === id)) openLobby(id); else renderList();
  }
  function close() {
    F.$("#lobby-drawer")?.remove(); document.body.classList.remove("lobby-open");
    F.store.set("lobbyOpen", false); L.cur = null; renderBtn();
  }
  const inner = () => F.$("#lobby-inner");

  function renderList() {
    L.cur = null; F.store.set("lobbyCur", null);
    const el = inner(); if (!el) return;
    el.innerHTML = `
      <div class="lb-head"><b class="lb-title">${F.ic("users")} Lobbies</b><button class="lb-x" data-lb="close" aria-label="Close">×</button></div>
      <div class="lb-scroll">
        ${L.invites.length ? `<div class="lb-sec">Invites</div>${L.invites.map((i) => `<div class="lb-inv"><img src="${F.avatarOf(i.inviter)}" alt=""><div class="lb-inv-t"><b>${F.esc(i.lobby.name)}</b><span class="muted">from ${F.displayName(i.inviter)}</span></div><button class="btn btn-primary btn-sm" data-join="${i.lobby_id}">Join</button><button class="btn btn-ghost btn-sm" data-decline="${i.lobby_id}">Decline</button></div>`).join("")}` : ""}
        <div class="lb-sec">Your lobbies</div>
        ${L.lobbies.length ? L.lobbies.map((l) => `<button class="lb-row" data-open="${l.id}"><span class="lb-ic">${F.esc(l.name.slice(0, 1).toUpperCase())}</span><span class="lb-row-t"><b>${F.esc(l.name)}</b><span class="muted">${l.role === "owner" ? "Owner" : "Member"}</span></span>${L.unread[l.id] ? `<span class="lb-unread">${L.unread[l.id]}</span>` : ""}</button>`).join("") : `<p class="muted lb-empty">No lobbies yet. Create one and invite friends by their @name. Only people you invite can join.</p>`}
        <form class="lb-create" id="lb-create"><input id="lb-name" maxlength="32" placeholder="New lobby name" autocomplete="off" aria-label="New lobby name"><button class="btn btn-primary btn-sm">Create</button></form>
      </div>`;
    el.onclick = async (e) => {
      const t = e.target.closest("[data-lb],[data-open],[data-join],[data-decline]"); if (!t) return;
      if (t.dataset.lb === "close") return close();
      if (t.dataset.open) return openLobby(t.dataset.open);
      if (t.dataset.join) return respond(t.dataset.join, true);
      if (t.dataset.decline) return respond(t.dataset.decline, false);
    };
    F.$("#lb-create").onsubmit = async (e) => {
      e.preventDefault();
      const name = F.$("#lb-name").value.trim(); if (!name) return;
      try { const { data, error } = await F.sb.rpc("lobby_create", { lobby_name: name }); if (error) throw error; await loadLists(); openLobby(data); }
      catch (er) { err(er); }
    };
  }

  async function respond(lobbyId, accept) {
    try {
      const { error } = await F.sb.rpc("lobby_respond", { l: lobbyId, accept }); if (error) throw error;
      document.dispatchEvent(new CustomEvent("flow:lobbyinvite", { detail: lobbyId }));
      await loadLists(); renderBtn();
      if (accept) { open(lobbyId); openLobby(lobbyId); F.toast("Joined the lobby", ""); } else if (isOpen()) renderList();
    } catch (e) { err(e); }
  }

  async function openLobby(id) {
    const lb = L.lobbies.find((l) => l.id === id); if (!lb) return renderList();
    L.cur = lb; F.store.set("lobbyCur", id);
    const el = inner(); if (!el) return;
    const owner = lb.owner_id === me().id;
    el.innerHTML = `
      <div class="lb-head"><button class="lb-back" data-lb="back" aria-label="All lobbies">‹</button><b class="lb-title lb-name">${F.esc(lb.name)}</b><button class="lb-x" data-lb="close" aria-label="Close">×</button></div>
      <div class="lb-members" id="lb-members"></div>
      ${owner ? `<form class="lb-invite" id="lb-invite" hidden><input id="lb-handle" placeholder="@name" autocomplete="off" aria-label="Invite by @name"><button class="btn btn-primary btn-sm">Invite</button></form>` : ""}
      <div class="lb-tabs"><button data-tab="chat" class="${L.tab === "chat" ? "active" : ""}">Chat</button><button data-tab="board" class="${L.tab === "board" ? "active" : ""}">Ranking</button><button data-tab="members" class="${L.tab === "members" ? "active" : ""}">Members</button></div>
      <div class="lb-body" id="lb-body"><div class="skeleton" style="height:120px;margin:12px"></div></div>
      <form class="lb-send" id="lb-send"><input id="lb-msg" maxlength="500" placeholder="Send a message…" autocomplete="off" aria-label="Message"><button class="btn btn-primary btn-sm" aria-label="Send">${F.ic("up")}</button></form>`;
    el.onclick = async (e) => {
      const t = e.target.closest("[data-lb],[data-tab],[data-kick],[data-copyca],[data-addm]"); if (!t) return;
      if (t.dataset.lb === "back") return renderList();
      if (t.dataset.lb === "close") return close();
      if (t.dataset.addm != null) { const f = F.$("#lb-invite"); if (f) { f.hidden = !f.hidden; if (!f.hidden) F.$("#lb-handle").focus(); } return; }
      if (t.dataset.tab) { L.tab = t.dataset.tab; F.$$(".lb-tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === L.tab)); F.$("#lb-send").hidden = L.tab !== "chat"; return renderBody(); }
      if (t.dataset.copyca) return F.copy(t.dataset.copyca, "Contract address copied");
      if (t.dataset.kick) {
        if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Sure?"; return; }
        try { const { error } = await F.sb.rpc("lobby_kick", { l: id, member: t.dataset.kick }); if (error) throw error; await loadMembers(); renderHeadMembers(); renderBody(); } catch (er) { err(er); }
      }
    };
    const inv = F.$("#lb-invite");
    if (inv) inv.onsubmit = async (e) => {
      e.preventDefault();
      const h = F.$("#lb-handle").value.trim(); if (!h) return;
      try { const { data, error } = await F.sb.rpc("lobby_invite", { l: id, handle: h }); if (error) throw error; F.$("#lb-handle").value = ""; inv.hidden = true; F.toast("Invite sent", `@${F.esc(data)} gets a notification to join.`); }
      catch (er) { err(er); }
    };
    F.$("#lb-send").onsubmit = async (e) => {
      e.preventDefault();
      const i = F.$("#lb-msg"), v = i.value.trim(); if (!v) return;
      i.value = "";
      try { const { error } = await F.sb.rpc("lobby_send", { l: id, k: "text", msg: v }); if (error) throw error; }
      catch (er) { i.value = v; err(er); }
    };
    F.$("#lb-send").hidden = L.tab !== "chat";
    await loadMembers(); renderHeadMembers();
    await loadMessages(); renderBtn();
    renderBody();
  }

  function renderHeadMembers() {
    const el = F.$("#lb-members"); if (!el || !L.cur) return;
    const owner = L.cur.owner_id === me().id;
    el.innerHTML = L.members.map((m) => `<a class="lb-av" href="profile?a=${F.esc(m.wallet)}" title="${F.esc(m.name || F.short(m.wallet))}"><img src="${F.avatarOf(m)}" alt="">${F.online?.has(m.wallet) ? '<i class="lb-on"></i>' : ""}${m.role === "owner" ? `<span class="lb-crown">${F.ic("crown")}</span>` : ""}</a>`).join("")
      + (owner && L.members.length < 10 ? `<button class="lb-add" data-addm title="Invite by @name" aria-label="Invite by @name">+</button>` : "");
  }

  function renderBody() {
    const b = F.$("#lb-body"); if (!b || !L.cur) return;
    if (L.tab === "chat") {
      b.innerHTML = `<div class="lb-msgs" id="lb-msgs">${L.msgs.length ? L.msgs.map(msgHtml).join("") : `<p class="muted lb-empty">No messages yet. Share a coin from its page with “Share to lobby”.</p>`}</div>`;
      fillCoins(b); scrollDown();
    } else if (L.tab === "members") {
      const owner = L.cur.owner_id === me().id;
      b.innerHTML = `<div class="lb-list">${L.members.map((m) => `<div class="lb-mem"><img src="${F.avatarOf(m)}" alt=""><span class="lb-mem-t"><a href="profile?a=${F.esc(m.wallet)}">${F.displayName(m)}</a><span class="muted">${m.role === "owner" ? "Owner" : "Member"} · ${F.online?.has(m.wallet) ? "online" : "offline"}</span></span>${owner && m.role !== "owner" ? `<button class="btn btn-ghost btn-sm" data-kick="${m.id}">Remove</button>` : ""}</div>`).join("")}</div>
        <div class="lb-foot">${owner ? `<button class="btn btn-ghost btn-sm lb-danger" id="lb-del">Delete lobby</button>` : `<button class="btn btn-ghost btn-sm lb-danger" id="lb-leave">Leave lobby</button>`}</div>`;
      const del = F.$("#lb-del"), lv = F.$("#lb-leave");
      const twice = (btn, fn) => (btn.onclick = async () => { if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = "Click again to confirm"; return; } try { await fn(); } catch (er) { err(er); } });
      if (del) twice(del, async () => { const { error } = await F.sb.rpc("lobby_delete", { l: L.cur.id }); if (error) throw error; await loadLists(); renderList(); F.toast("Lobby deleted", ""); });
      if (lv) twice(lv, async () => { const { error } = await F.sb.rpc("lobby_leave", { l: L.cur.id }); if (error) throw error; await loadLists(); renderList(); F.toast("You left the lobby", ""); });
    } else {
      b.innerHTML = `<div class="skeleton" style="height:120px;margin:12px"></div>`;
      F.sb.rpc("lobby_board", { l: L.cur.id }).then(({ data, error }) => {
        if (error || L.tab !== "board") return;
        const rows = (data || []).map((r) => ({ ...r, p: L.members.find((m) => m.id === r.user_id) })).filter((r) => r.p).sort((a, c) => c.paper_cash - a.paper_cash);
        b.innerHTML = `<div class="lb-list"><div class="lb-board-h"><span>Member</span><span>Paper cash</span><span>Real trades 7d</span></div>${rows.map((r, i) => `<div class="lb-board"><span class="lb-rank">${i + 1}</span><img src="${F.avatarOf(r.p)}" alt=""><span class="lb-board-n">${F.displayName(r.p)}</span><b class="${r.paper_cash >= 100 ? "up" : "down"}">${F.money(+r.paper_cash)}</b><span class="muted">${r.real_trades} · ${(+r.real_sol).toFixed(2)} SOL</span></div>`).join("")}</div><p class="note lb-note">Everyone starts paper mode with $100. Paper cash doesn't count coins still held.</p>`;
      });
    }
  }
  const scrollDown = () => { const m = F.$("#lb-msgs"); if (m) m.scrollTop = m.scrollHeight; };
  function appendMsg(m) {
    if (L.tab !== "chat") return;
    const box = F.$("#lb-msgs"); if (!box) return;
    box.querySelector(".lb-empty")?.remove();
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.insertAdjacentHTML("beforeend", msgHtml(m));
    fillCoins(box);
    if (near || m.user_id === me()?.id) scrollDown();
  }
  function msgHtml(m) {
    const who = m.user ? F.displayName(m.user) : "Someone", t = F.ago(Date.parse(m.created_at));
    if (m.kind === "system") return `<div class="lb-sys">${who} ${F.esc(m.body || "")}</div>`;
    if (m.kind === "trade" || m.kind === "paper") {
      const buy = m.side === "buy", amt = m.kind === "paper" ? F.money(+m.amount) : `${(+m.amount || 0).toFixed(3)} SOL`;
      return `<a class="lb-trade" href="coin?c=${F.esc(m.mint)}"><span class="${buy ? "up" : "down"}">${buy ? F.ic("buy") : F.ic("sell")}</span><span>${who} ${buy ? "bought" : "sold"} <b>$${F.esc(m.symbol || "coin")}</b> · ${amt}${m.kind === "paper" ? ' <i class="lb-tag">paper</i>' : ""}</span><span class="muted">${t}</span></a>`;
    }
    const mine = m.user_id === me()?.id;
    const head = `<div class="lb-m-h"><img src="${F.avatarOf(m.user)}" alt=""><span>${who}</span><span class="muted">${t}</span></div>`;
    if (m.kind === "coin") return `<div class="lb-m ${mine ? "mine" : ""}">${head}<div class="lb-coin" data-coin="${F.esc(m.mint)}"><div class="lb-coin-top"><img class="lb-coin-img" src="${F.img(null, m.mint)}" alt=""><span class="lb-coin-n"><b>$${F.esc(m.symbol || "coin")}</b><span class="muted lb-coin-px">…</span></span></div>
      <div class="lb-coin-ca"><span class="mono">${F.esc(F.short(m.mint, 6))}</span><button class="linkish" data-copyca="${F.esc(m.mint)}">${F.icons.copy} Copy CA</button></div>
      <div class="lb-coin-risk muted">${F.ic("warn")} Check the risk signals on the coin page before you buy.</div>
      <a class="btn btn-buy btn-sm lb-coin-go" href="coin?c=${F.esc(m.mint)}">Open & trade</a></div></div>`;
    return `<div class="lb-m ${mine ? "mine" : ""}">${head}<div class="lb-txt">${F.esc(m.body || "")}</div></div>`;
  }
  // price, change, picture for shared coins
  async function fillCoins(root) {
    const els = [...root.querySelectorAll(".lb-coin[data-coin]:not([data-filled])")]; if (!els.length) return;
    const mints = [...new Set(els.map((e) => e.dataset.coin))].filter((x) => !L.coinInfo.has(x));
    if (mints.length && F.coinsByMint) { try { const m = await F.coinsByMint(mints); mints.forEach((k) => L.coinInfo.set(k, m.get(k) || null)); } catch {} }
    els.forEach((e) => {
      const c = L.coinInfo.get(e.dataset.coin); e.dataset.filled = 1; if (!c) return;
      const img = e.querySelector(".lb-coin-img"); if (img) img.src = F.img(c.image, c.mint);
      const px = e.querySelector(".lb-coin-px"); const ch = c.chg?.h24;
      if (px) px.innerHTML = `${F.price(c.priceUsd)} ${ch != null ? `<span class="${ch >= 0 ? "up" : "down"}">${F.fmtPct(ch)}</span>` : ""} · MC ${F.usd(c.mcap)} · Liq ${F.usd(c.liq)}`;
      const risk = e.querySelector(".lb-coin-risk");
      if (risk && c.liq != null && (c.liq < 10000 || (c.mcap && c.mcap < 5e6 && c.liq < c.mcap * 0.03))) risk.innerHTML = `${F.ic("warn")} Very low liquidity for its size. Be careful.`;
    });
  }

  /* ---------- share a coin (coin page) ---------- */
  F.lobby = {
    open, close,
    respond,
    async shareCoin(mint, symbol) {
      if (!me()) return F.auth?.signIn?.();
      if (!L.lobbies.length) await loadLists();
      if (!L.lobbies.length) { F.toast("No lobby yet", "Create a lobby first, then invite friends by their @name.", "warn"); return open(); }
      const send = async (l) => {
        try { const { error } = await F.sb.rpc("lobby_send", { l: l.id, k: "coin", m: mint, sym: symbol }); if (error) throw error; F.toast("Shared", `$${F.esc(symbol)} was shared to ${F.esc(l.name)}.`); open(l.id); }
        catch (e) { err(e); }
      };
      if (L.lobbies.length === 1) return send(L.lobbies[0]);
      const m = F.h(`<div class="modal-bg"><div class="modal" style="max-width:360px"><h3 style="margin-top:0">Share $${F.esc(symbol)} to…</h3><div class="lb-pick">${L.lobbies.map((l, i) => `<button class="lb-row" data-i="${i}"><span class="lb-ic">${F.esc(l.name.slice(0, 1).toUpperCase())}</span><span class="lb-row-t"><b>${F.esc(l.name)}</b></span></button>`).join("")}</div><button class="btn btn-ghost" style="width:100%;margin-top:10px" data-x>Cancel</button></div></div>`);
      m.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) { m.remove(); send(L.lobbies[+b.dataset.i]); } else if (e.target === m || e.target.closest("[data-x]")) m.remove(); };
      document.body.appendChild(m);
    },
  };

  /* ---------- boot ---------- */
  async function boot() {
    if (!me() || !F.sb) { L.lobbies = []; L.invites = []; renderBtn(); close(); return; }
    await loadLists(); renderBtn();
    countUnread();
    if (F.store.get("lobbyOpen", false) && window.innerWidth > 900) open();
  }
  document.addEventListener("flow:auth", boot);
  document.addEventListener("flow:online", () => { if (L.cur) renderHeadMembers(); });
  const wait = setInterval(() => { if (F.$("#lobby-slot")) { clearInterval(wait); if (me()) boot(); else renderBtn(); } }, 200);
  setTimeout(() => clearInterval(wait), 15000);
})();
