/* FLOW support: "Contact staff" chat for members, ticket inbox for staff (admin panel),
   staff closes tickets, members rate the help 1-5 stars, ratings shown at the top. */
(function () {
  const F = window.FLOW;
  if (!F) return;
  const me = () => F.auth?.profile;
  const err = (e) => F.toast("Couldn't do that", F.esc(e?.message || String(e)), "warn");
  const time = (t) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  /* ---------- stars ---------- */
  const STAR = '<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z"/>';
  F.stars = (v, size = 14) => {
    let h = "";
    for (let i = 1; i <= 5; i++) {
      const fill = Math.max(0, Math.min(1, v - (i - 1)));
      h += `<svg class="st" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="sg${i}${Math.round(fill * 100)}"><stop offset="${fill}" stop-color="#f5b23c"/><stop offset="${fill}" stop-color="#2a3346"/></linearGradient></defs><g fill="url(#sg${i}${Math.round(fill * 100)})">${STAR}</g></svg>`;
    }
    return `<span class="stars" title="${(+v).toFixed(1)} out of 5">${h}</span>`;
  };

  /* ---------- rating summary (everyone can see it) ---------- */
  async function reviewsHtml() {
    let d = null;
    try { ({ data: d } = await F.sb.rpc("support_reviews", { lim: 6 })); } catch {}
    if (!d || !d.count) return `<div class="sup-rev empty"><div class="sup-rev-score"><b>New</b>${F.stars(0, 16)}<span class="muted">No reviews yet. Be the first to rate our support.</span></div></div>`;
    const tot = d.count, dist = d.dist || {};
    const bars = [5, 4, 3, 2, 1].map((k) => { const n = +dist[k] || 0; return `<div class="sup-bar"><span>${k}</span><i><b style="width:${tot ? (n / tot) * 100 : 0}%"></b></i><span class="muted">${n}</span></div>`; }).join("");
    const recent = (d.recent || []).filter((r) => r.review).slice(0, 3).map((r) => `<div class="sup-quote">${F.stars(r.rating, 11)}<p>${F.esc(r.review)}</p><span class="muted">${F.esc(r.name || F.short(r.wallet || ""))} · ${F.ago(Date.parse(r.rated_at))} ago</span></div>`).join("");
    return `<div class="sup-rev"><div class="sup-rev-score"><b>${(+d.avg).toFixed(1)}</b>${F.stars(+d.avg, 16)}<span class="muted">${tot} review${tot === 1 ? "" : "s"} of our support</span></div><div class="sup-bars">${bars}</div></div>${recent ? `<div class="sup-quotes">${recent}</div>` : ""}`;
  }

  /* ---------- message list ---------- */
  const P = new Map();
  async function profiles(ids) {
    const need = [...new Set(ids)].filter((i) => i && !P.has(i));
    if (need.length) { const { data } = await F.sb.from("profiles").select("id,wallet,name,avatar_url").in("id", need); (data || []).forEach((p) => P.set(p.id, p)); }
  }
  const bubble = (m, viewerIsStaff) => {
    const p = P.get(m.user_id) || { id: m.user_id };
    const mine = m.user_id === me()?.id;
    return `<div class="sup-msg ${mine ? "mine" : ""} ${m.is_staff ? "staff" : ""}">
      <img src="${F.avatarOf(p)}" alt="">
      <div><div class="sup-msg-top"><b>${F.displayName(p)}</b>${m.is_staff ? '<span class="staff-tag">Staff</span>' : viewerIsStaff ? '<span class="muted">member</span>' : ""}<span class="muted">${time(m.created_at)}</span></div>
      <div class="sup-msg-body">${F.esc(m.body)}</div></div></div>`;
  };

  // mounts a live conversation into el; returns { stop }
  function mountThread(el, ticket, { staff = false, onChange } = {}) {
    let msgs = [], ch = null, stopped = false;
    const draw = (stick = true) => {
      const list = F.$(".sup-list", el); if (!list) return;
      list.innerHTML = msgs.length ? msgs.map((m) => bubble(m, staff)).join("") : `<div class="sup-empty">${staff ? "No messages yet." : "Staff usually reply within a few hours."}</div>`;
      if (stick) list.scrollTop = list.scrollHeight;
    };
    const open = ticket.status === "open";
    el.innerHTML = `<div class="sup-thread">
      <div class="sup-list"></div>
      ${open ? `<form class="sup-send"><textarea class="input" maxlength="1000" rows="2" placeholder="${staff ? "Reply as staff…" : "Write a message to staff…"}"></textarea><button class="btn btn-primary">${F.icons.send} Send</button></form>` : `<div class="sup-closed">${F.ic("check")} This ticket is closed${ticket.closed_at ? " · " + time(ticket.closed_at) : ""}</div>`}
    </div>`;
    (async () => {
      const { data } = await F.sb.from("support_messages").select("*").eq("ticket_id", ticket.id).order("created_at");
      msgs = data || []; await profiles(msgs.map((m) => m.user_id)); if (!stopped) draw();
    })();
    ch = F.sb.channel("sup-" + ticket.id + "-" + Math.random().toString(36).slice(2, 7))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `ticket_id=eq.${ticket.id}` }, async (pl) => {
        if (msgs.some((m) => m.id === pl.new.id)) return; msgs.push(pl.new); await profiles([pl.new.user_id]); draw();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "support_tickets", filter: `id=eq.${ticket.id}` }, (pl) => { if (pl.new.status !== ticket.status) onChange && onChange(pl.new); })
      .subscribe();
    const form = F.$(".sup-send", el);
    if (form) {
      const ta = F.$("textarea", form);
      ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
      form.onsubmit = async (e) => {
        e.preventDefault(); const body = ta.value.trim(); if (!body) return;
        const btn = F.$("button", form); btn.disabled = true;
        const { data, error } = await F.sb.from("support_messages").insert({ ticket_id: ticket.id, user_id: me().id, body }).select().single();
        btn.disabled = false;
        if (error) return err(error);
        ta.value = ""; if (!msgs.some((m) => m.id === data.id)) { msgs.push(data); await profiles([data.user_id]); draw(); }
      };
    }
    return { stop: () => { stopped = true; if (ch) F.sb.removeChannel(ch); } };
  }
  F.supportThread = mountThread;

  /* ---------- member side: the Contact staff window ---------- */
  F.openSupport = async () => {
    if (!F.auth?.enabled || !F.sb) return F.toast("Support isn't available", "", "warn");
    document.querySelector(".sup-modal-bg")?.remove();
    const m = F.h(`<div class="modal-bg sup-modal-bg"><div class="modal sup-modal">
      <div class="sup-head"><h3>${F.ic("chat")} Contact staff</h3><button class="icon-btn" data-x aria-label="Close">${F.icons.close}</button></div>
      <div id="sup-rev"><div class="skeleton" style="height:76px"></div></div>
      <div id="sup-main"></div></div></div>`);
    let thread = null;
    const close = () => { thread && thread.stop(); m.remove(); };
    m.onclick = (e) => { if (e.target === m || e.target.closest("[data-x]")) close(); };
    document.body.appendChild(m);
    reviewsHtml().then((h) => { const r = F.$("#sup-rev", m); if (r) r.innerHTML = h; });
    const main = F.$("#sup-main", m);

    const render = async () => {
      thread && thread.stop(); thread = null;
      if (!me()) {
        main.innerHTML = `<div class="sup-signin"><p>Connect your wallet and sign in so staff know who they're helping.</p><button class="btn btn-primary" id="sup-in">${F.icons.wallet} Sign in</button></div>`;
        F.$("#sup-in", m).onclick = async () => { await F.auth.signIn(); setTimeout(render, 600); };
        return;
      }
      main.innerHTML = '<div class="skeleton" style="height:180px"></div>';
      const { data: tickets, error } = await F.sb.from("support_tickets").select("*").eq("user_id", me().id).order("created_at", { ascending: false }).limit(20);
      if (error) { main.innerHTML = `<div class="sup-empty">${F.esc(error.message)}</div>`; return; }
      const open = (tickets || []).find((t) => t.status === "open");
      const toRate = (tickets || []).find((t) => t.status === "closed" && t.rating == null);
      const past = (tickets || []).filter((t) => t !== open);
      const pastHtml = past.length ? `<div class="sup-past"><div class="sup-sub">Your earlier tickets</div>${past.map((t) => `<div class="sup-pt"><span>${F.esc(t.subject)}</span><span class="muted">${time(t.created_at)}</span>${t.rating ? F.stars(t.rating, 12) : '<span class="muted">not rated</span>'}</div>`).join("")}</div>` : "";

      if (open) {
        main.innerHTML = `<div class="sup-ticket"><div class="sup-tk-h"><b>${F.esc(open.subject)}</b><span class="sup-status open">Open</span></div><div id="sup-th"></div></div>${pastHtml}`;
        thread = mountThread(F.$("#sup-th", m), open, { onChange: () => render() });
        return;
      }
      let rateHtml = "";
      if (toRate) rateHtml = `<div class="sup-rate" id="sup-rate"><b>How did staff do with “${F.esc(toRate.subject)}”?</b>
        <div class="sup-pick" id="sup-pick">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-st="${i}" aria-label="${i} star${i > 1 ? "s" : ""}"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg></button>`).join("")}</div>
        <textarea class="input" id="sup-rtxt" maxlength="280" rows="2" placeholder="Tell others what went well or what could be better (optional)"></textarea>
        <button class="btn btn-primary" id="sup-rgo" disabled>Send rating</button></div>`;
      main.innerHTML = `${rateHtml}<form class="sup-new" id="sup-new"><div class="sup-sub">Start a new ticket</div>
        <input class="input" id="sup-subj" maxlength="80" placeholder="What do you need help with? (e.g. My trade didn't show up)">
        <textarea class="input" id="sup-body" maxlength="1000" rows="4" placeholder="Describe the problem. Add the coin, transaction or wallet if it helps. Staff will never ask for your seed phrase or private key."></textarea>
        <button class="btn btn-primary" id="sup-go">${F.icons.send} Send to staff</button></form>${pastHtml}`;
      if (toRate) {
        let stars = 0;
        const pick = F.$("#sup-pick", m);
        const paint = (n) => F.$$("[data-st]", pick).forEach((b) => b.classList.toggle("on", +b.dataset.st <= n));
        pick.onmouseover = (e) => { const b = e.target.closest("[data-st]"); if (b) paint(+b.dataset.st); };
        pick.onmouseleave = () => paint(stars);
        pick.onclick = (e) => { const b = e.target.closest("[data-st]"); if (!b) return; stars = +b.dataset.st; paint(stars); F.$("#sup-rgo", m).disabled = false; };
        F.$("#sup-rgo", m).onclick = async () => {
          const { error: e2 } = await F.sb.rpc("support_rate", { tid: toRate.id, stars, txt: F.$("#sup-rtxt", m).value });
          if (e2) return err(e2);
          F.toast("Thanks for your rating", ""); reviewsHtml().then((h) => { const r = F.$("#sup-rev", m); if (r) r.innerHTML = h; }); render();
        };
      }
      F.$("#sup-new", m).onsubmit = async (e) => {
        e.preventDefault();
        const subject = F.$("#sup-subj", m).value.trim(), body = F.$("#sup-body", m).value.trim();
        if (subject.length < 3) return F.toast("Add a short subject", "", "warn");
        if (!body) return F.toast("Describe the problem", "", "warn");
        const btn = F.$("#sup-go", m); btn.disabled = true;
        const { data: t, error: e1 } = await F.sb.from("support_tickets").insert({ user_id: me().id, subject }).select().single();
        if (e1) { btn.disabled = false; return err(e1); }
        const { error: e3 } = await F.sb.from("support_messages").insert({ ticket_id: t.id, user_id: me().id, body });
        if (e3) err(e3);
        F.toast("Ticket sent", "Staff will reply here. You'll get a notification."); render();
      };
    };
    render();
  };

  /* ---------- staff side: inbox used by the admin panel ---------- */
  F.supportAdmin = (el) => {
    const S = { status: "open", sel: null, tickets: [], thread: null };
    el.innerHTML = `<div class="sup-admin">
      <div class="sup-inbox"><div class="sup-filter"><button data-s="open">Open</button><button data-s="closed">Closed</button></div><div id="sa-list"></div></div>
      <div class="sup-convo" id="sa-convo"><div class="sup-empty">Pick a ticket to read and reply.</div></div></div>`;
    const list = F.$("#sa-list", el), convo = F.$("#sa-convo", el);
    const load = async () => {
      F.$$("[data-s]", el).forEach((b) => b.classList.toggle("on", b.dataset.s === S.status));
      list.innerHTML = '<div class="skeleton" style="height:120px"></div>';
      const { data, error } = await F.sb.from("support_tickets").select("*").eq("status", S.status).order(S.status === "open" ? "last_msg_at" : "closed_at", { ascending: false }).limit(100);
      if (error) { list.innerHTML = `<div class="sup-empty">${F.esc(error.message)}</div>`; return; }
      S.tickets = data || []; await profiles(S.tickets.map((t) => t.user_id));
      list.innerHTML = S.tickets.length ? S.tickets.map((t) => { const p = P.get(t.user_id) || {}; return `<button class="sa-item ${S.sel === t.id ? "on" : ""}" data-t="${t.id}"><img src="${F.avatarOf(p)}" alt=""><div><b>${F.esc(t.subject)}</b><span class="muted">${F.displayName(p)} · ${F.ago(Date.parse(t.last_msg_at))} ago</span></div>${t.rating ? F.stars(t.rating, 11) : ""}</button>`; }).join("") : `<div class="sup-empty">${S.status === "open" ? "No open tickets. Nice." : "No closed tickets yet."}</div>`;
    };
    const open = async (id) => {
      S.sel = id; F.$$(".sa-item", el).forEach((b) => b.classList.toggle("on", +b.dataset.t === id));
      const t = S.tickets.find((x) => x.id === id); if (!t) return;
      S.thread && S.thread.stop();
      const p = P.get(t.user_id) || {};
      convo.innerHTML = `<div class="sup-tk-h"><div><b>${F.esc(t.subject)}</b><div class="muted" style="font-size:12px">${F.displayName(p)} · opened ${time(t.created_at)}${t.rating ? ` · rated ${t.rating}/5` : ""}</div></div>
        ${t.status === "open" ? `<button class="btn btn-buy btn-sm" id="sa-close">${F.ic("check")} Close ticket</button>` : `<button class="btn btn-ghost btn-sm" id="sa-reopen">Reopen</button>`}</div>
        ${t.review ? `<div class="sup-quote">${F.stars(t.rating, 12)}<p>${F.esc(t.review)}</p></div>` : ""}<div id="sa-th"></div>`;
      S.thread = mountThread(F.$("#sa-th", convo), t, { staff: true, onChange: () => { load(); } });
      const c = F.$("#sa-close", convo), r = F.$("#sa-reopen", convo);
      if (c) c.onclick = async () => { const { error } = await F.sb.rpc("support_close", { tid: t.id }); if (error) return err(error); F.toast("Ticket closed", "The member can now rate the support."); S.thread.stop(); convo.innerHTML = '<div class="sup-empty">Ticket closed.</div>'; load(); };
      if (r) r.onclick = async () => { const { error } = await F.sb.rpc("support_reopen", { tid: t.id }); if (error) return err(error); S.status = "open"; await load(); open(t.id); };
    };
    el.onclick = (e) => {
      const s = e.target.closest("[data-s]"); if (s) { S.status = s.dataset.s; S.sel = null; S.thread && S.thread.stop(); convo.innerHTML = '<div class="sup-empty">Pick a ticket to read and reply.</div>'; load(); return; }
      const b = e.target.closest(".sa-item"); if (b) open(+b.dataset.t);
    };
    // new tickets / messages come in live
    const ch = F.sb.channel("sup-admin").on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => load()).subscribe();
    load();
    return { stop: () => { F.sb.removeChannel(ch); S.thread && S.thread.stop(); } };
  };

  // open from a notification link (?support=1)
  if (F.qs("support")) { const go = () => (F.auth?.profile !== undefined ? F.openSupport() : null); setTimeout(go, 1200); }
})();
