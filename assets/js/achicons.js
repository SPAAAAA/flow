/* FLOW achievement badges — custom set drawn for FLOW.
   Each rarity has its own badge shape and colour; every achievement has its own symbol.
   F.achIcon(a, on) returns an inline SVG. Locked badges are drawn in grey. */
(function () {
  const F = window.FLOW || (window.FLOW = {});
  // 24×24 line symbols (stroke = currentColor). "f:" prefix = filled detail.
  const G = {
    wave: '<path d="M2 15c2.5-3 5-3 7.5 0s5 3 7.5 0 3-3 5 0"/><path d="M4 9c2-2.5 4-2.5 6 0s4 2.5 6 0"/><path d="M2 20c2.5-2 5-2 7.5 0s5 2 7.5 0 3-2 5 0"/>',
    camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/><path d="M17.5 10.5h.01"/>',
    idcard: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5.2 16.2c.8-1.8 5.8-1.8 6.6 0M14 10h4.5M14 13.5h3"/>',
    note: '<path d="M6 3h8l4 4v8"/><path d="M14 3v4h4M6 3v18h7"/><path d="M9 11h6M9 14.5h3"/><path d="m15 21 6-6-2-2-6 6v2z"/>',
    picture: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="m3.5 18 5.5-5.5 4 4 2.5-2.5 5 4.5"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5"/><path d="M12 9C9 9 7 7.8 7 6s2.2-2.4 3.4-1.2C11.6 6 12 9 12 9zm0 0c3 0 5-1.2 5-3s-2.2-2.4-3.4-1.2C12.4 6 12 9 12 9z"/>',
    bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    candle: '<path d="M12 2.5v4M12 17.5v4"/><rect x="8.5" y="6.5" width="7" height="11" rx="1.2"/>',
    candles: '<path d="M7 3v3M7 15v3M17 7v3M17 18v3"/><rect x="4.5" y="6" width="5" height="9" rx="1"/><rect x="14.5" y="10" width="5" height="8" rx="1"/>',
    chart: '<path d="M3 3v18h18"/><path d="m6.5 15 4-4.5 3 3 6-7"/><path d="M15.5 6.5h4v4"/>',
    robot: '<rect x="4.5" y="7.5" width="15" height="11.5" rx="3"/><path d="M12 7.5v-3M12 4.5h.01M2.5 12v3M21.5 12v3"/><circle cx="9" cy="12.5" r="1.3"/><circle cx="15" cy="12.5" r="1.3"/><path d="M9.5 16h5"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5M4 9.5h16"/><path d="M6 10v7.5M10 10v7.5M14 10v7.5M18 10v7.5M3 20.5h18M4 17.5h16"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    folders: '<path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h13"/><path d="M6.5 5h4l1.5 2h7a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-12.5A1.5 1.5 0 0 1 5 14.5v-8A1.5 1.5 0 0 1 6.5 5z"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke-width="3"/>',
    fish: '<path d="M2.5 12c3-4.5 9-5.5 13.5-2.5L21 6v12l-5-3.5C11.5 17.5 5.5 16.5 2.5 12z"/><path d="M7.5 11h.01" stroke-width="2.6"/>',
    dolphin: '<path d="M3 16c2-5 7-8.5 12.5-8 1-2 3-3 4.5-3-.6 1.4-.8 2.6-.3 3.8 1.2 1.6 1.8 3.3 1.8 5.2l-3.5-1.5c-3.5 2.5-8.5 3.5-15 3.5z"/><path d="m9 13.5 1.8 4.5 2.2-4.5"/>',
    shark: '<path d="M2 19c3-2 6-2 9 0s6 2 9 0"/><path d="M5 16.5C8.5 15 11 10 12.5 3.5c1.6 4.4 3.8 9 7 12.5"/><path d="M12.5 3.5c-.4 5 .4 9.5 2.2 13"/>',
    whale: '<path d="M2.5 13.5C2.5 18 6.5 20 11 20c5.5 0 9.5-3 9.5-8.5 0-1.5-.5-2.6-1.5-3.5"/><path d="M19 8c-.5-2.5-2-4-4-4 1.2 1.2 1.5 2.5 1.2 4 1.2-.8 2-.8 2.8 0z"/><path d="M2.5 13.5h10c1.5 0 2.5-.8 3-2"/><path d="M7 16.5h.01" stroke-width="2.6"/><path d="M8 4c0 2-1 3-1 3M5 4.5 7 7l2-2.5"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
    drumstick: '<path d="M15.5 3.5a5.5 5.5 0 0 1 4 9.3c-1.8 1.8-4.2 2.2-6.2 1.6l-3.3 3.3a2.3 2.3 0 1 1-3 2.7 2.3 2.3 0 1 1 2.7-3l3.3-3.3c-.6-2-.2-4.4 1.6-6.2a5.4 5.4 0 0 1 .9-.8"/>',
    rocket: '<path d="M12 2.5c3.8 2.6 5.5 6.6 5 11.5l-2.5 3h-5L7 14c-.5-4.9 1.2-8.9 5-11.5z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M7 14l-2.5 2.5V20L9 17.5M17 14l2.5 2.5V20L15 17.5M10.5 20h3"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><path d="M11.5 12.5h.01M14 16h.01M8.5 16.5h.01" stroke-width="2.6"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    bag: '<path d="M9 3.5h6l-1.5 3.5h-3z"/><path d="M10.5 7C6 9 4 13 4 16.5 4 19 6 20.5 8.5 20.5h7c2.5 0 4.5-1.5 4.5-4C20 13 18 9 13.5 7"/><path d="M13.6 11.6c-.3-.7-1-1.1-1.8-1.1-1 0-1.8.6-1.8 1.4 0 2 3.8 1.2 3.8 3.2 0 .8-.8 1.4-1.9 1.4-.8 0-1.6-.4-1.9-1.1M12 9.5v1M12 16.5v1"/>',
    printer: '<path d="M6.5 9V3.5h11V9"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6.5 14.5h11V21h-11z"/><path d="M9 17h6M9 19h4M17.5 12h.01"/>',
    skull: '<path d="M12 3a7.5 7.5 0 0 0-5 13.1V20h10v-3.9A7.5 7.5 0 0 0 12 3z"/><circle cx="9" cy="11.5" r="1.7"/><circle cx="15" cy="11.5" r="1.7"/><path d="M10.5 20v-2M13.5 20v-2M11.5 15h1"/>',
    megaphone: '<path d="M3 10v4h3l9 5V5L6 10z"/><path d="M6 14l1.5 5.5H10L9 15M18.5 9a4 4 0 0 1 0 6"/>',
    pencil: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="m14.5 5.5 3 3"/>',
    mic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7"/>',
    news: '<path d="M4 4.5h13v15H6a2 2 0 0 1-2-2z"/><path d="M17 8.5h3v9a2 2 0 0 1-4 0"/><path d="M7.5 8h6M7.5 11h6M7.5 14h3.5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    orb: '<circle cx="12" cy="10" r="7"/><path d="M6.5 21h11l-1.5-4.5h-8z"/><path d="M9 8.5a3 3 0 0 1 3-2.5"/>',
    thumb: '<path d="M7 10.5v10H4v-10z"/><path d="M7 10.5 11 3c1.6 0 2.6 1.3 2.3 2.9L12.7 9H19a2 2 0 0 1 2 2.3l-1.2 7.3a2.3 2.3 0 0 1-2.3 1.9H7"/>',
    clap: '<path d="M8 11 5 8a1.5 1.5 0 0 1 2.1-2.1l5 5"/><path d="m9.5 7.5-1-1a1.5 1.5 0 0 1 2.1-2.1l5.5 5.5c2.5 2.5 2.5 6 .3 8.2s-5.6 2.2-8.2-.3L4.5 13a1.5 1.5 0 0 1 2.1-2.1"/><path d="M18 3l-.6 2M21 6l-2 .6"/>',
    bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
    star: '<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z"/>',
    poll: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16.5V12M12 16.5V7.5M16 16.5v-3"/>',
    checkbox: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="m8 12.5 3 3 5.5-6"/>',
    bubble: '<path d="M21 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4.6A8 8 0 1 1 21 11.5z"/><path d="M9 11.5h.01M12.5 11.5h.01M16 11.5h.01" stroke-width="2.6"/>',
    bubbles: '<path d="M15.5 9.5a6 6 0 0 1-8.7 5.4L3 16l1.1-3.4A6 6 0 1 1 15.5 9.5z"/><path d="M17.5 9a5.5 5.5 0 0 1 2.5 8l1 3-3.3-1a5.5 5.5 0 0 1-7-1.5"/>',
    comment: '<path d="M20.5 15a2 2 0 0 1-2 2H8l-4.5 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/><path d="M8 8h9M8 12h6"/>',
    heart: '<path d="M12 20.5S3 15 3 9a4.8 4.8 0 0 1 9-2.4A4.8 4.8 0 0 1 21 9c0 6-9 11.5-9 11.5z"/>',
    handshake: '<path d="M11 17.5 9 19.5a1.5 1.5 0 0 1-2.1-2.1"/><path d="m2.5 11.5 4-4 4 1.5 3-1.5 3 .5 5 4"/><path d="M14 8 9.5 12.5a1.6 1.6 0 0 0 2.3 2.3L14.5 12l4 4a1.5 1.5 0 0 1-2.1 2.1l-1-1M13.5 17.5a1.5 1.5 0 0 1-2.1 2.1L10 18.2M6.5 15l-3-3"/>',
    mail: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3 6.5 9 6.5 9-6.5"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6 6 0 0 1 3.5 6.5"/>',
    clapper: '<path d="M3.5 10h17v9.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="m3.2 10-.7-3.5 15.8-3.4.8 3.5z"/><path d="m7.3 5.6 2.6 3M12.2 4.5l2.6 3.2"/>',
    stadium: '<ellipse cx="12" cy="8" rx="9" ry="3.5"/><path d="M3 8v8c0 2 4 3.5 9 3.5s9-1.5 9-3.5V8"/><path d="M8 11v8M16 11v8M12 11.5v8"/>',
    shieldcheck: '<path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    sunrise: '<path d="M3 18h18M5.5 18a6.5 6.5 0 0 1 13 0"/><path d="M12 3v4M4.2 8.7l2 2M19.8 8.7l-2 2M8.5 21.5h7"/>',
    flame: '<path d="M12 21.5c4 0 7-2.8 7-7 0-4.5-3.5-6.5-4.5-11-2 2-3 4.2-3 6.5-1-1-2-2.2-2-4.2-3 3-4.5 5.5-4.5 8.7 0 4.2 3 7 7 7z"/><path d="M12 21.5c-1.7 0-3-1.2-3-3 0-1.8 1.5-3 3-5 1.5 2 3 3.2 3 5 0 1.8-1.3 3-3 3z"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3M12 15v2"/>',
    monitor: '<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8.5 20.5h7M12 16.5v4M6.5 8l3 2.5-3 2.5M11.5 13h4"/>',
    house: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v12h14V9"/><path d="M10 21v-6h4v6"/>',
    medal: '<path d="M7.5 2.5h3.5l1 4.5 1-4.5h3.5L13.5 10h-3z"/><circle cx="12" cy="15.5" r="6"/><path d="m12 12.5.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3z"/>',
    helmet: '<path d="M3 15.5a9 9 0 0 1 18 0z"/><path d="M2 15.5h20v2.5H2zM12 6.5v9M7 9.5l1.5 6M17 9.5l-1.5 6"/>',
    heartcoin: '<circle cx="12" cy="12" r="9"/><path d="M12 16.5s-4-2.5-4-5.3A2.2 2.2 0 0 1 12 10a2.2 2.2 0 0 1 4 1.2c0 2.8-4 5.3-4 5.3z"/>',
    tophat: '<path d="M7 4.5h10v11H7z"/><path d="M2.5 16c3 2.5 16 2.5 19 0M7 12.5h10"/>',
    temple: '<path d="M2.5 9 12 3.5 21.5 9z"/><path d="M5 11v7.5M9.5 11v7.5M14.5 11v7.5M19 11v7.5M3 21h18M3.5 18.5h17"/>',
    coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><path d="M12 9v6M10 10.5h4M10 13.5h4"/>',
    rose: '<path d="M12 11.5c-3 0-5-2-5-4.5 1.5 0 2.5-1.5 5-3 2.5 1.5 3.5 3 5 3 0 2.5-2 4.5-5 4.5z"/><path d="M12 11.5v10M12 17c-2.5 0-4-1.5-4.5-3.5 2.5 0 3.5 1 4.5 2.5M12 15.5c1-1.5 2-2.5 4.5-2.5-.5 2-2 3.5-4.5 3.5"/>',
    tv: '<rect x="2.5" y="6.5" width="19" height="13" rx="2.5"/><path d="m8 2.5 4 4 4-4M10 10.5v5l4.5-2.5z"/>',
    micstand: '<rect x="9.5" y="2.5" width="5" height="8" rx="2.5"/><path d="M7 8.5a5 5 0 0 0 10 0M12 13.5v8M8.5 21.5h7"/><path d="M18 4l2-1.5M18 7.5h2.5"/>',
    radio: '<rect x="2.5" y="8" width="19" height="13" rx="2.5"/><path d="M5.5 8 17 3"/><circle cx="8.5" cy="14.5" r="3"/><path d="M14.5 12.5h4M14.5 16.5h4"/>',
    headphones: '<path d="M3.5 18v-5.5a8.5 8.5 0 0 1 17 0V18"/><rect x="2.5" y="13.5" width="5" height="7" rx="1.8"/><rect x="16.5" y="13.5" width="5" height="7" rx="1.8"/>',
    map: '<path d="m3 6.5 6-3 6 3 6-3v14l-6 3-6-3-6 3z"/><path d="M9 3.5v14M15 6.5v14"/>',
    silver: '<circle cx="12" cy="14" r="6.5"/><path d="M8 2.5 10.5 8M16 2.5 13.5 8"/><path d="M10.5 11.5v5M13.5 11.5v5"/>',
    gold: '<circle cx="12" cy="14" r="6.5"/><path d="M8 2.5 10.5 8M16 2.5 13.5 8"/><path d="M11 12l1.5-1v6"/>',
    diamond: '<path d="M6.5 3.5h11l4 5.5L12 21 2.5 9z"/><path d="M2.5 9h19M9 3.5 7.5 9 12 21l4.5-12L15 3.5"/>',
    trident: '<path d="M12 21.5V5M6 3v5a6 6 0 0 0 12 0V3"/><path d="M12 3l-1.5 2.5h3zM6 3 4.5 5.5M6 3l1.5 2.5M18 3l-1.5 2.5M18 3l1.5 2.5"/>',
    podium: '<path d="M9 8.5h6v12H9zM3 13.5h6v7H3zM15 15.5h6v5h-6z"/><path d="m12 2.5.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3z"/>',
    calendar3: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01" stroke-width="2.4"/>',
    gauge: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="m12 14 4.5-5"/><circle cx="12" cy="14.5" r="1.5"/><path d="M6.5 12h1M12 6.5v1M17 12h.5"/>',
    userplus: '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20.5a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
    flag: '<path d="M5 21.5V3"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
    squad: '<circle cx="12" cy="7" r="3"/><circle cx="5.5" cy="10" r="2.3"/><circle cx="18.5" cy="10" r="2.3"/><path d="M7 20a5 5 0 0 1 10 0M1.5 19a4 4 0 0 1 5.5-3.7M22.5 19a4 4 0 0 0-5.5-3.7"/>',
    castle: '<path d="M3 21V9h3v2.5h3V9h3v2.5h3V9h3v2.5h3V9h-3"/><path d="M3 21h18V9M10 21v-4a2 2 0 0 1 4 0v4"/><path d="M3 9V5h3v2h3V5h3v2"/>',
    signal: '<path d="M4 19.5v-3M9 19.5v-7M14 19.5v-11M19 19.5V4.5"/>',
    satellite: '<path d="m7 10 3-3 7 7-3 3z"/><path d="m4.5 7.5 3-3 2.5 2.5-3 3zM14 17l3-3 2.5 2.5-3 3z"/><path d="M14.5 21.5a7 7 0 0 0 7-7M14.5 18a3.5 3.5 0 0 0 3.5-3.5"/>',
    broadcast: '<circle cx="12" cy="10" r="2"/><path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.5 3.5a9 9 0 0 0 0 13M18.5 3.5a9 9 0 0 1 0 13M12 12l-3 9.5M12 12l3 9.5M10 18h4"/>',
    trophy: '<path d="M7 3.5h10V9a5 5 0 0 1-10 0z"/><path d="M17 5h3v1.5a3.5 3.5 0 0 1-3.5 3.5M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M12 14v3.5M8 21h8l-1-3.5H9z"/>',
    shirt: '<path d="M8.5 3 3 6l2 4.5 2-1V21h10V9.5l2 1L21 6l-5.5-3a3.5 3.5 0 0 1-7 0z"/>',
    drop: '<path d="M12 2.5S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.5 12 2.5z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
    hanger: '<path d="M12 7.5a2.5 2.5 0 1 1 2.5-2.5"/><path d="M12 7.5v1.5L2.5 16.5a1.5 1.5 0 0 0 .9 2.5h17.2a1.5 1.5 0 0 0 .9-2.5L12 9"/>',
    crown: '<path d="M3 7.5 7.5 12 12 4.5l4.5 7.5L21 7.5 19 18H5z"/><path d="M5 21h14"/>',
    mirror: '<ellipse cx="12" cy="9.5" rx="6" ry="7"/><path d="M12 16.5v5M8.5 21.5h7M9.5 7.5a3 3 0 0 1 2.5-2"/>',
    hourglass: '<path d="M6 2.5h12M6 21.5h12M7 2.5c0 5 5 6.5 5 9.5s-5 4.5-5 9.5M17 2.5c0 5-5 6.5-5 9.5s5 4.5 5 9.5"/><path d="M9.5 19h5l-2.5-3z"/>',
    dino: '<circle cx="8" cy="8" r="4.5"/><circle cx="8" cy="8" r="1.5"/><path d="M11.2 11.2 20 20M16 16l2.5-2.5M18.5 18.5l2-2"/>',
    laurel: '<path d="M7 20.5C3.8 18 2.8 14 3.8 9.5M17 20.5c3.2-2.5 4.2-6.5 3.2-11"/><path d="M4 15.5c1.5-.3 2.8.5 3.3 1.8M3.6 11.8c1.4-.4 2.7.3 3.2 1.6M5.5 18.8c1.4-.5 2.8.1 3.4 1.3M20 15.5c-1.5-.3-2.8.5-3.3 1.8M20.4 11.8c-1.4-.4-2.7.3-3.2 1.6M18.5 18.8c-1.4-.5-2.8.1-3.4 1.3"/><path d="m12 5 1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z"/>',
    trophystars: '<path d="M8 6.5h8V11a4 4 0 0 1-8 0z"/><path d="M16 8h2.5v.8A2.8 2.8 0 0 1 15.7 11.6M8 8H5.5v.8a2.8 2.8 0 0 0 2.8 2.8M12 15v2.5M9 21h6l-.8-3.5H9.8z"/><path d="M4 3.5h.01M12 2.5h.01M20 3.5h.01" stroke-width="3"/>',
    ticket: '<path d="M3 7.5a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 3v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-3z"/><path d="M14.5 6v2.5M14.5 11v2M14.5 15.5V18"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    tent: '<path d="M12 3.5v-1M12 3.5 2.5 20.5h19z"/><path d="M12 3.5 8 20.5M12 3.5l4 17M12 2.5l3 1.5-3 1"/>',
    cake: '<path d="M4 12.5h16v8H4z"/><path d="M4 16c2 1.5 4 1.5 5.3 0 1.4 1.5 4 1.5 5.4 0 1.3 1.5 3.3 1.5 5.3 0M8 12.5V9.5M12 12.5V9.5M16 12.5V9.5"/><path d="M8 6.5c.8-.8.8-1.7 0-2.7-.8 1-.8 1.9 0 2.7zM12 6.5c.8-.8.8-1.7 0-2.7-.8 1-.8 1.9 0 2.7zM16 6.5c.8-.8.8-1.7 0-2.7-.8 1-.8 1.9 0 2.7z"/>',
    shield1: '<path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z"/><path d="m10.5 9.5 2-1.5v8"/>',
    x2: '<path d="M4 8l5 8M9 8l-5 8"/><path d="M12.5 10a3 3 0 0 1 6 .2c0 2.8-6 3.5-6 5.8h6.5"/>',
  };
  // achievement id -> [symbol, small label on the ribbon (optional)]
  const MAP = {
    welcome: ["wave"], cheese: ["camera"], named: ["idcard"], bio: ["note"], banner: ["picture"], linked: ["link"], complete: ["gift"], alert: ["bell"],
    t1: ["candle", "1"], t10: ["candles", "10"], t50: ["chart", "50"], t250: ["robot", "250"], t1000: ["bank", "1K"],
    c5: ["compass", "5"], c25: ["folders", "25"], c100: ["dice", "100"],
    v1: ["fish", "1 SOL"], v10: ["dolphin", "10"], v50: ["shark", "50"], v250: ["whale", "250"],
    p1: ["cash"], p10: ["drumstick", "10"], x2: ["x2"], x10: ["rocket", "10X"], x100: ["moon", "100X"],
    sol1: ["trend", "1 SOL"], sol10: ["bag", "10"], sol100: ["printer", "100"], rekt: ["skull"],
    post1: ["megaphone"], post10: ["pencil", "10"], post100: ["mic", "100"], post500: ["news", "500"],
    call5: ["target", "5"], call50: ["orb", "50"], like1: ["thumb"], like50: ["clap", "50"], viral: ["bolt"], like500: ["star", "500"],
    poll: ["poll"], vote10: ["checkbox", "10"],
    chat50: ["bubble", "50"], chat500: ["bubbles", "500"], cmt25: ["comment", "25"], likes100: ["heart", "100"], follow5: ["handshake", "5"],
    dm: ["mail"], fans10: ["people", "10"], fans100: ["clapper", "100"], fans1000: ["stadium", "1K"], watchdog: ["shieldcheck"],
    s3: ["sunrise", "3"], s7: ["flame", "7"], s14: ["calendar", "14"], s30: ["lock", "30"], s100: ["monitor", "100"],
    d30: ["house", "30"], d100: ["medal", "100"], d365: ["helmet", "365"],
    tip1: ["heartcoin"], tip1sol: ["tophat", "1 SOL"], tip10sol: ["temple", "10"], tipped: ["coin"], fans5: ["rose", "5"], stack: ["tv", "10"],
    room1: ["micstand"], room100: ["radio", "100"], room1000: ["headphones", "1K"], rooms10: ["map", "10"],
    rk1: ["silver"], rk2: ["gold"], rk3: ["diamond"], rk4: ["trident"], podium: ["podium"], seasons3: ["calendar3", "3"], pts1000: ["gauge", "1K"],
    team_join: ["userplus"], team_own: ["flag"], team10: ["squad", "10"], team50: ["castle", "50"], tcall1: ["signal"], tcall25: ["satellite", "25"], team_chat: ["broadcast", "100"], team_top: ["shield1"],
    dressed: ["shirt"], drip: ["drop"], collector_c: ["hanger", "10"], collector_all: ["crown"], invite_style: ["mirror"],
    early: ["hourglass"], og: ["dino"], champ: ["laurel"], dynasty: ["trophystars", "5"], inv1: ["ticket"], inv10: ["globe", "10"], inv50: ["tent", "50"], year: ["cake", "1Y"],
  };
  // rarity palettes: [top, bottom, rim, glyph shadow]
  const PAL = {
    u: ["#aeb6c6", "#5b6476", "#d9dee8", "#2b303b"],
    c: ["#4cf0b0", "#0d9b66", "#b6ffe2", "#064a31"],
    r: ["#6fb0ff", "#2457e6", "#c8e0ff", "#10307f"],
    e: ["#c29bff", "#6a35ea", "#ecdfff", "#341779"],
    l: ["#ffe58a", "#f09a0b", "#fff4cc", "#7a4a00"],
  };
  const LOCK = ["#2c323f", "#1b1f28", "#3b4252", "#0b0d12"];
  // badge outline per rarity (96×96 box)
  const SHAPE = {
    u: '<circle cx="48" cy="48" r="40"/>',
    c: '<rect x="10" y="10" width="76" height="76" rx="22"/>',
    r: '<path d="M48 6 84 27v42L48 90 12 69V27z"/>',
    e: '<path d="M48 6 84 18v28c0 23-15 39-36 46C27 85 12 69 12 46V18z"/>',
    l: '<path d="M48 4l10.5 9.2 13.9-1.5 2.8 13.7 12.1 7-5.7 12.6 5.7 12.6-12.1 7-2.8 13.7-13.9-1.5L48 92l-10.5-9.2-13.9 1.5-2.8-13.7-12.1-7L14.4 50.6 8.7 38l12.1-7 2.8-13.7 13.9 1.5z"/>',
  };
  const INNER = {
    u: '<circle cx="48" cy="48" r="33"/>',
    c: '<rect x="17" y="17" width="62" height="62" rx="16"/>',
    r: '<path d="M48 14.5 77 31.3v33.4L48 81.5 19 64.7V31.3z"/>',
    e: '<path d="M48 13.5 77 23v23c0 19-12 32-29 38-17-6-29-19-29-38V23z"/>',
    l: '<circle cx="48" cy="48" r="31"/>',
  };
  let uid = 0;
  F.achGlyph = G;
  F.achBadge = (glyph, r, on, label, size) => {
    const k = ++uid, p = on ? PAL[r] : LOCK, g = G[glyph] || G.star;
    const gc = on ? "#ffffff" : "#5d6577";
    const lb = label ? `<g><rect x="${48 - (label.length * 4.2 + 9)}" y="74" width="${label.length * 8.4 + 18}" height="17" rx="8.5" fill="${on ? "#0b0d12" : "#12151c"}" stroke="${on ? p[0] : "#3b4252"}" stroke-width="1.5"/><text x="48" y="86.3" text-anchor="middle" font-family="IBM Plex Mono,ui-monospace,monospace" font-size="10.5" font-weight="700" fill="${on ? p[2] : "#6b7386"}">${label}</text></g>` : "";
    return `<svg class="achb" viewBox="0 0 96 96" ${size ? `width="${size}" height="${size}"` : ""} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><linearGradient id="ab${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>
<radialGradient id="ah${k}" cx=".5" cy=".2" r=".7"><stop offset="0" stop-color="#fff" stop-opacity="${on ? 0.45 : 0.08}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<g fill="url(#ab${k})" stroke="${p[2]}" stroke-opacity="${on ? 0.9 : 0.6}" stroke-width="2.5" stroke-linejoin="round">${SHAPE[r]}</g>
<g fill="url(#ah${k})">${SHAPE[r]}</g>
<g fill="none" stroke="${on ? "#ffffff" : "#ffffff"}" stroke-opacity="${on ? 0.28 : 0.06}" stroke-width="1.5">${INNER[r]}</g>
<g transform="translate(26 ${label ? 22 : 26}) scale(1.83)" fill="none" stroke="${p[3]}" stroke-opacity="${on ? 0.55 : 0.6}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="transform-box:view-box"><g transform="translate(.4 .7)">${g}</g></g>
<g transform="translate(26 ${label ? 22 : 26}) scale(1.83)" fill="none" stroke="${gc}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${g}</g>
${lb}</svg>`;
  };
  F.achIcon = (a, on, size) => { const m = MAP[a.id] || ["star"]; return F.achBadge(m[0], a.r, on, m[1], size); };
  F.achIconMap = MAP;
})();
