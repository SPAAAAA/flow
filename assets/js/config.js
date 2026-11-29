/* =========================================================
   FLOW — site configuration
   This is the ONLY file you normally need to edit.
   ========================================================= */
window.FLOW_CONFIG = {
  siteName: "FLOW",
  tagline: "Trade Solana meme coins at the speed of flow.",

  // Solana RPC endpoint — used for wallet balances, holders and confirmations.
  // The free public endpoint below is heavily rate-limited and often blocks
  // browsers. Get a free key at https://www.helius.dev and paste the URL here:
  //   "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY"
  // In the Helius dashboard, restrict the key to your site's domain.
  // Helius key: in the Helius dashboard, limit it to spaaaaa.github.io so nobody else can use it.
  rpcUrl: "https://mainnet.helius-rpc.com/?api-key=15e207d3-d71e-4d9d-a139-3ca8e1e0c20e",

  // Jupiter swap API — routes every trade across all Solana DEXes
  // (including pump.fun bonding curves and PumpSwap).
  //   Free tier : https://lite-api.jup.ag/swap/v1   (no key)
  //   With key  : https://api.jup.ag/swap/v1        (key from https://portal.jup.ag)
  jupiterBase: "https://lite-api.jup.ag/swap/v1",
  jupiterApiKey: "",

  // Optional FLOW fee on each trade, in basis points (100 = 1%). 0 = no fee.
  // Requires a Jupiter referral fee account — see README → "Earning fees".
  // Fee goes to a fee-only wrapped-SOL account owned by wallet 5ZfqZdmid5jMVixfTZULPNvzRKtxxfCXYW6Xn8E6yDn7
  // (address derived from that wallet with seed "flow-fees"). It is NOT the wallet's normal wSOL account,
  // so the owner trading on FLOW can't close it. Buys and sells both touch SOL, so every trade pays the fee in SOL.
  // The site checks this account exists before charging, so trades never break.
  platformFeeBps: 50,
  feeAccount: "3UboKLabQ6wxXVMa3DXvZnW5L9VCfHJvcspTscZy2m9Y",

  // Default slippage in basis points (500 = 5%). Users can change it per trade.
  defaultSlippageBps: 500,

  // Quick-buy buttons on the trade panel (SOL)
  quickBuys: [0.1, 0.5, 1, 5],

  // Mint addresses you never want shown (scams, impersonators…)
  blocklist: [],

  // Mint addresses always pinned at the top of the home page
  featured: [],

  // Approx. market cap (USD) at which a pump.fun bonding-curve coin graduates.
  // Only used to draw progress bars for coins still on the curve.
  graduationMcapUsd: 69000,

  // Supabase (global chat, member profiles, who's online).
  // From your Supabase project → Project Settings → API. The anon/publishable
  // key is safe to put in the browser — access is protected by the database rules.
  supabaseUrl: "https://jdsgoxjnavuyyvnrwosw.supabase.co",
  supabaseAnonKey: "sb_publishable_3sQSPPULWJjuxqFpcDXLpA_XT9bH63M",

  // Wallets that get the FOUNDER badge (only editable here in the repo)
  founders: ["5ZfqZdmid5jMVixfTZULPNvzRKtxxfCXYW6Xn8E6yDn7"],
  // Admins: red name + ADMIN badge everywhere. Admin rights themselves come from is_admin in the database.
  admins: ["5uq7aV8n5LdiKtGjnnzNB9tsdHC8ecftakhb32ATAP3Z"],

  // Social links shown in the sidebar and page footer (leave "" to hide)
  socials: {
    discord: "https://discord.gg/r9q5V9vGsQ",
    instagram: "https://www.instagram.com/flow.solana/",
    tiktok: "https://www.tiktok.com/@flow.solana",
    x: "",
    telegram: ""
  }
};
