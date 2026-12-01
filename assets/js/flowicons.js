/* FLOW icon set — custom drawn, replaces every emoji on the site.
   F.ic(name)        line icon in the current text colour
   F.medal(i)        1st / 2nd / 3rd place medal (i = 0, 1, 2), plain number after that
   F.rankIcon(id)    season rank emblem (bronze, silver, gold, diamond, legend)
   F.emblem(value)   team emblem symbol (also understands the old emoji values)
   Designs live in the "04 · Icons" board of the FLOW — Redesign Figma file. */
(function () {
  const F = window.FLOW || (window.FLOW = {});
  const P = {
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12 20.5 3.5M17 3.5h3.5V7"/>',
    crown: '<path d="M3.5 8 8 12l4-6.5 4 6.5 4.5-4-1.8 10H5.3z"/><path d="M5.5 21h13"/>',
    money: '<path d="M9 3.5h6l-1.4 3.2h-3.2z"/><path d="M10.4 6.7C6.2 8.7 4.5 12.4 4.5 15.8c0 2.6 2 4.7 4.6 4.7h5.8c2.6 0 4.6-2.1 4.6-4.7 0-3.4-1.7-7.1-5.9-9.1"/><path d="M13.7 11.4c-.3-.6-1-1-1.8-1-1 0-1.8.6-1.8 1.4 0 2 3.8 1.1 3.8 3.1 0 .8-.8 1.4-1.9 1.4-.8 0-1.5-.4-1.9-1M12 9.4v1M12 16.4v1"/>',
    pen: '<path d="M14.5 4.5 19.5 9.5 9 20H4v-5z"/><path d="m12.5 6.5 5 5M4 20l4.3-.2"/>',
    party: '<path d="M4 20.5 9 7l8 8z"/><path d="M7.2 12 12 16.8M14 4.5c.6 1.6.3 2.6-.8 3.5M19.5 10c-1.6-.6-2.7-.2-3.5.8M17 3.5v2M20.5 6.5h-2M11.5 3l.6 1.4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/>',
    wave: '<path d="M2.5 9.5c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1.4"/><path d="M2.5 15c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1.4"/>',
    chat: '<path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.4A8 8 0 1 1 20.5 11.5z"/>',
    hand: '<path d="M8 12.5V5.8a1.5 1.5 0 0 1 3 0v5.7M11 11.5V4.5a1.5 1.5 0 0 1 3 0v7M14 11.5V6a1.5 1.5 0 0 1 3 0v8.5c0 4-2.6 6.5-6.2 6.5-2.3 0-3.8-.9-5.1-2.7L3.3 15a1.6 1.6 0 0 1 2.4-2l2.3 2"/>',
    hi: '<path d="M7.5 11.5 5.3 9.3a1.5 1.5 0 0 1 2.1-2.1l4.4 4.4M9.5 8.3 8 6.8a1.5 1.5 0 0 1 2.1-2.1l5.2 5.2M12.5 7.2l-.6-.6a1.5 1.5 0 0 1 2.1-2.1l4.7 4.7c3 3 3 7 .4 9.5s-6.5 2.4-9.4-.5L4.6 13a1.5 1.5 0 0 1 2.1-2.1l2.2 2.2"/><path d="M3 4.5c.3-1 1-1.6 2-1.8M20 3.5c1 .4 1.5 1.1 1.6 2"/>',
    bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
    tip: '<circle cx="9.5" cy="12" r="6.5"/><path d="M9.5 9v6M7.5 10.5h4M7.5 13.5h4M17 7.5l4 4.5-4 4.5M14.5 12H21"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.4-1.2-1.6-1.2-3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10" cy="7.5" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
    sparkle: '<path d="M12 3c.6 4.2 2.2 6.4 6.5 7-4.3.6-5.9 2.8-6.5 7-.6-4.2-2.2-6.4-6.5-7 4.3-.6 5.9-2.8 6.5-7zM19 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.2-2.2.9-2.5 2.5-.3-1.6-1-2.3-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/>',
    rocket: '<path d="M12 2.5c3.6 2.5 5.2 6.2 4.8 10.8L14.5 16h-5l-2.3-2.7C6.8 8.7 8.4 5 12 2.5z"/><circle cx="12" cy="9.5" r="1.7"/><path d="M7.3 13.5 5 16v3.5l4-2.5M16.7 13.5 19 16v3.5l-4-2.5M10.5 19.5h3"/>',
    trophy: '<path d="M7 3.5h10V9a5 5 0 0 1-10 0z"/><path d="M17 5h3v1.5A3.5 3.5 0 0 1 16.5 10M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M12 14v3.5M8 21h8l-1-3.5H9z"/>',
    season: '<path d="M8 2.5h3l1 4 1-4h3l-2.5 6.5h-3z"/><circle cx="12" cy="15" r="6.5"/><path d="M12 11.5v7M9.2 13.3l5.6 3.4M14.8 13.3l-5.6 3.4"/>',
    heart: '<path d="M12 20.5S3 15 3 9a4.8 4.8 0 0 1 9-2.4A4.8 4.8 0 0 1 21 9c0 6-9 11.5-9 11.5z"/>',
    columns: '<path d="M2.5 9 12 3.5 21.5 9z"/><path d="M5 11v7M9.5 11v7M14.5 11v7M19 11v7M3 21h18"/>',
    pin: '<path d="M12 21.5s7-6.4 7-12a7 7 0 0 0-14 0c0 5.6 7 12 7 12z"/><circle cx="12" cy="9.5" r="2.5"/>',
    up: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    down: '<path d="m3 7 6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
    poll: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16.5V12M12 16.5V7.5M16 16.5v-3"/>',
    flame: '<path d="M12 21.5c4 0 7-2.8 7-7 0-4.5-3.5-6.5-4.5-11-2 2-3 4.2-3 6.5-1-1-2-2.2-2-4.2-3 3-4.5 5.5-4.5 8.7 0 4.2 3 7 7 7z"/><path d="M12 21.5c-1.7 0-3-1.2-3-3 0-1.8 1.5-3 3-5 1.5 2 3 3.2 3 5 0 1.8-1.3 3-3 3z"/>',
    follow: '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20.5a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
    buy: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M8 12.5l4 4 4-4"/>',
    sell: '<circle cx="12" cy="12" r="9"/><path d="M12 16.5v-9M8 11.5l4-4 4 4"/>',
    at: '<circle cx="12" cy="12" r="3.8"/><path d="M15.8 8.5v4.8c0 1.6 1 2.7 2.4 2.7 1.8 0 2.8-1.8 2.8-4a9 9 0 1 0-3.5 7.1"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    handshake: '<path d="m2.5 11.5 4-4 4 1.5 3-1.5 3 .5 5 4"/><path d="M14 8 9.5 12.5a1.6 1.6 0 0 0 2.3 2.3L14.5 12l4 4a1.5 1.5 0 0 1-2.1 2.1l-1-1M13.5 17.5a1.5 1.5 0 0 1-2.1 2.1L10 18.2M6.5 15l-3-3M11 17.5 9 19.5a1.5 1.5 0 0 1-2.1-2.1"/>',
    ticket: '<path d="M3 7.5a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 3v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-3z"/><path d="M14.5 6v2.5M14.5 11v2M14.5 15.5V18"/>',
    megaphone: '<path d="M3 10v4h3l9 5V5L6 10z"/><path d="M6 14l1.5 5.5H10L9 15M18.5 9a4 4 0 0 1 0 6"/>',
    star: '<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    unlock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M7.5 10.5V7.5a4.5 4.5 0 0 1 8.7-1.6"/>',
    lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    mic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7"/>',
    mute: '<path d="M3 3l18 18M9 9v1.5a3 3 0 0 0 5.1 2.1M15 9.3V5.5a3 3 0 0 0-5.7-1.3M5.5 11a6.5 6.5 0 0 0 10.6 5M18.5 11a6.4 6.4 0 0 1-.4 2.3M12 17.5v4M8.5 21.5h7"/>',
    repeat: '<path d="M17 2.5l3 3-3 3"/><path d="M3.5 11.5v-1a5 5 0 0 1 5-5H20M7 21.5l-3-3 3-3"/><path d="M20.5 12.5v1a5 5 0 0 1-5 5H4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6 6 0 0 1 3.5 6.5"/>',
    shield: '<path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  };
  F.ic = (n, cls = "") => `<svg class="fi${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.dot}</svg>`;
  F.icPaths = P;

  // place medals: ribbon + disc with the place number
  const MED = [["#ffe58a", "#e9a20c", "#7a4a00"], ["#e6ebf2", "#9aa5b8", "#3b4252"], ["#ffbe8a", "#c2652a", "#5a2a0b"]];
  F.medalSvg = (i) => { const [a, b, c] = MED[i]; return `<svg class="medal-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 1.5h4l1.3 6.5H8.3zM17 1.5h-4l-1.3 6.5h4z" fill="#4d8dff"/><path d="M7 1.5h4l1.3 6.5H8.3z" fill="#2f6be0"/><circle cx="12" cy="15" r="7.2" fill="${b}"/><circle cx="12" cy="15" r="5.6" fill="${a}"/><text x="12" y="18.4" text-anchor="middle" font-family="IBM Plex Sans Condensed,IBM Plex Sans,sans-serif" font-size="9.5" font-weight="700" fill="${c}">${i + 1}</text></svg>`; };
  F.medal = (i) => (i <= 2 ? F.medalSvg(i) : `<span class="rank-n">${i + 1}</span>`);

  // season rank emblems
  const RK = {
    bronze: ["#ffbe8a", "#b0561f", '<path d="M12 7v10M8.5 10.5 12 7l3.5 3.5"/>'],
    silver: ["#eef2f8", "#8a95a8", '<path d="M8.5 13 12 9.5l3.5 3.5M8.5 16.5 12 13l3.5 3.5"/>'],
    gold: ["#ffe58a", "#e39a0a", '<path d="m12 7.3 1.4 2.9 3.2.5-2.3 2.2.5 3.2-2.8-1.5-2.8 1.5.5-3.2-2.3-2.2 3.2-.5z"/>'],
    diamond: ["#a8f0ff", "#2a8fd6", '<path d="M9.3 8.5h5.4l2 2.6L12 17l-4.7-5.9zM7.3 11.1h9.4M12 17l-1.6-5.9.9-2.6M12 17l1.6-5.9-.9-2.6"/>'],
    legend: ["#8cb4ff", "#2f45d8", '<path d="M7 11c1.7-1.8 3.3-1.8 5 0s3.3 1.8 5 0M7 14.5c1.7-1.8 3.3-1.8 5 0s3.3 1.8 5 0"/>'],
  };
  let rk = 0;
  F.rankIcon = (id) => { const r = RK[id] || RK.bronze, k = "rk" + ++rk; return `<svg class="rank-ic" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${r[0]}"/><stop offset="1" stop-color="${r[1]}"/></linearGradient></defs><path d="M12 1.5 21 6.7v10.6L12 22.5 3 17.3V6.7z" fill="url(#${k})"/><path d="M12 1.5 21 6.7v10.6L12 22.5 3 17.3V6.7z" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1"/><g fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${r[2]}</g></svg>`; };

  // team emblems: drawn in white on the team colour
  const EM = {
    wave: '<path d="M2.5 9.5c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1.4"/><path d="M2.5 15c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1.4"/>',
    whale: '<path d="M2.5 13C2.5 17.5 6 20 10.5 20c5.6 0 10-3.2 10-8.6 0-1.2-.4-2.3-1-3.1"/><path d="M19.5 8.3c-.6-2.6-2.2-4-4.3-4 1.2 1.3 1.6 2.7 1.3 4.2 1.1-.8 2-.8 3 0zM2.5 13h10.2c1.6 0 2.6-.8 3.1-2.1"/><path d="M7 16h.01" stroke-width="2.8"/>',
    shark: '<path d="M2 18.5c3-2 6-2 9 0s6 2 9 0"/><path d="M5 16c3.5-1.5 6-6.5 7.5-13 1.6 4.4 3.8 9 7 12.5"/>',
    frog: '<circle cx="7.5" cy="7.5" r="2.8"/><circle cx="16.5" cy="7.5" r="2.8"/><path d="M4.8 9.5C3.6 11 3 12.6 3 14.3 3 18 7 20 12 20s9-2 9-5.7c0-1.7-.6-3.3-1.8-4.8M8 15c2.6 1.6 5.4 1.6 8 0M7.5 7.5h.01M16.5 7.5h.01" />',
    ape: '<path d="M7 9.5C7 6 9.2 3.5 12 3.5S17 6 17 9.5"/><circle cx="4.8" cy="11" r="2.3"/><circle cx="19.2" cy="11" r="2.3"/><path d="M7 9.5c0 1.6.6 2.7 1.5 3.3-1.2 1-1.9 2.4-1.9 3.9 0 2.6 2.4 4.3 5.4 4.3s5.4-1.7 5.4-4.3c0-1.5-.7-2.9-1.9-3.9.9-.6 1.5-1.7 1.5-3.3M10 9.8h.01M14 9.8h.01M10.5 17h3"/>',
    bull: '<path d="M3 4c0 3 1.8 5 4.5 5.5M21 4c0 3-1.8 5-4.5 5.5"/><path d="M7.5 9.5h9c.8 4-.6 7-1.6 9.2-.4.9-1.3 1.8-2.9 1.8s-2.5-.9-2.9-1.8C8.1 16.5 6.7 13.5 7.5 9.5z"/><path d="M10 17.5h.01M14 17.5h.01M10.5 12.5h.01M13.5 12.5h.01"/>',
    bear: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M5 12.5a7 7 0 0 1 14 0c0 4.4-3.1 8-7 8s-7-3.6-7-8z"/><path d="M10 16.5c.6.6 1.2.9 2 .9s1.4-.3 2-.9M12 14.5v2M9.5 11.5h.01M14.5 11.5h.01"/>',
    rocket: '<path d="M12 2.5c3.6 2.5 5.2 6.2 4.8 10.8L14.5 16h-5l-2.3-2.7C6.8 8.7 8.4 5 12 2.5z"/><circle cx="12" cy="9.5" r="1.7"/><path d="M7.3 13.5 5 16v3.5l4-2.5M16.7 13.5 19 16v3.5l-4-2.5M10.5 19.5h3"/>',
    diamond: '<path d="M6.5 3.5h11l4 5.5L12 21 2.5 9z"/><path d="M2.5 9h19M9 3.5 7.5 9 12 21l4.5-12L15 3.5"/>',
    flame: '<path d="M12 21.5c4 0 7-2.8 7-7 0-4.5-3.5-6.5-4.5-11-2 2-3 4.2-3 6.5-1-1-2-2.2-2-4.2-3 3-4.5 5.5-4.5 8.7 0 4.2 3 7 7 7z"/><path d="M12 21.5c-1.7 0-3-1.2-3-3 0-1.8 1.5-3 3-5 1.5 2 3 3.2 3 5 0 1.8-1.3 3-3 3z"/>',
    bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
    crown: '<path d="M3.5 8 8 12l4-6.5 4 6.5 4.5-4-1.8 10H5.3z"/><path d="M5.5 21h13"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    brain: '<path d="M12 5.5a3 3 0 0 0-5.6-1.4A3 3 0 0 0 4 8a3 3 0 0 0-.5 5.4A3.3 3.3 0 0 0 7 18.5a3 3 0 0 0 5 1.5zM12 5.5a3 3 0 0 1 5.6-1.4A3 3 0 0 1 20 8a3 3 0 0 1 .5 5.4 3.3 3.3 0 0 1-3.5 5.1 3 3 0 0 1-5 1.5"/><path d="M12 5.5V20M8.5 9.5c1 0 1.8.8 1.8 1.8M15.5 9.5c-1 0-1.8.8-1.8 1.8M8.5 15c1 0 1.8-.6 1.8-1.5M15.5 15c-1 0-1.8-.6-1.8-1.5"/>',
    clover: '<path d="M12 12C9.5 12 7.5 10.5 7.5 8.3a2.4 2.4 0 0 1 4.5-1.2 2.4 2.4 0 0 1 4.5 1.2C16.5 10.5 14.5 12 12 12zM12 12c0 2.5-1.5 4.5-3.7 4.5a2.4 2.4 0 0 1-1.2-4.5A2.4 2.4 0 0 1 8.3 7.5M12 12c0 2.5 1.5 4.5 3.7 4.5a2.4 2.4 0 0 0 1.2-4.5 2.4 2.4 0 0 0-1.2-4.5"/><path d="M12 12c.5 4 2 7 4.5 9.5"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><path d="M15.5 4.5v3M14 6h3"/>',
    skull: '<path d="M12 3a7.5 7.5 0 0 0-5 13.1V20h10v-3.9A7.5 7.5 0 0 0 12 3z"/><circle cx="9" cy="11.5" r="1.7"/><circle cx="15" cy="11.5" r="1.7"/><path d="M10.5 20v-2M13.5 20v-2M11.5 15h1"/>',
    dragon: '<path d="M4 19.5c2-1 3-3 3-5.5 0-3.6 2.7-6.5 6.5-6.5l2-3.5 1 3.6 3.5-1.1-2 3.4c1.2 1 2 2.4 2 4.1 0 3-2.5 5.5-6 5.5H9.5"/><path d="M14.5 11h.01M9.5 19.5 7 22M17.5 15.5h-3"/>',
    eagle: '<path d="M2.5 9.5C6 8 9 8.5 12 11c3-2.5 6-3 9.5-1.5-2 .5-3.5 1.5-4.5 3l2 .5-3 2.5L17 18h-3.5L12 21l-1.5-3H7l1-2.5-3-2.5 2-.5c-1-1.5-2.5-2.5-4.5-3z"/><path d="M12 11v4"/>',
    chip: '<rect x="3.5" y="3.5" width="17" height="17" rx="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M6 18l2.1-2.1M15.9 8.1 18 6"/>',
  };
  F.EMBLEMS = Object.keys(EM);
  const OLD = { "🌊": "wave", "🐋": "whale", "🦈": "shark", "🐸": "frog", "🦍": "ape", "🐂": "bull", "🐻": "bear", "🚀": "rocket", "💎": "diamond", "🔥": "flame", "⚡": "bolt", "👑": "crown", "🎯": "target", "🧠": "brain", "🍀": "clover", "🌙": "moon", "☠️": "skull", "☠": "skull", "🐉": "dragon", "🦅": "eagle", "🎰": "chip" };
  F.emblemId = (v) => (EM[v] ? v : OLD[v] || "wave");
  F.emblem = (v) => `<svg class="emb-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EM[F.emblemId(v)]}</svg>`;
  F.emblemPaths = EM;
})();
