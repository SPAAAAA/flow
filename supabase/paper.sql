-- =========================================================
-- FLOW paper trading (100 practice SOL, live prices fetched by the server so
-- nobody can fake a fill) + live trade feed. Run after support.sql. Safe to re-run.
-- =========================================================
create extension if not exists http with schema extensions;

create table if not exists public.paper_accounts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  balance    numeric not null default 100 check (balance >= 0),
  reset_at   timestamptz not null default now(),
  resets     int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.paper_trades (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  mint       text not null check (mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  symbol     text,
  image      text,
  side       text not null check (side in ('buy','sell')),
  sol        numeric not null check (sol >= 0),
  tokens     numeric not null check (tokens >= 0),
  price_sol  numeric not null,
  price_usd  numeric,
  created_at timestamptz not null default now()
);
create index if not exists paper_trades_user_idx on public.paper_trades (user_id, mint, created_at);
create index if not exists paper_trades_time_idx on public.paper_trades (created_at desc);

alter table public.paper_accounts enable row level security;
alter table public.paper_trades enable row level security;
revoke all on public.paper_accounts from anon, authenticated;
revoke all on public.paper_trades from anon, authenticated;
grant select on public.paper_accounts to anon, authenticated;
grant select on public.paper_trades to anon, authenticated;
drop policy if exists "paper accounts readable" on public.paper_accounts;
create policy "paper accounts readable" on public.paper_accounts for select using (true);
drop policy if exists "paper trades readable" on public.paper_trades;
create policy "paper trades readable" on public.paper_trades for select using (true);

-- live price for a coin (best SOL market on DEX Screener), read by the database itself
create or replace function public.paper_price(m text)
returns table (price_sol numeric, price_usd numeric, symbol text, image text)
language plpgsql security definer set search_path = public, extensions as $$
declare r record; best jsonb;
begin
  if m !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' then raise exception 'Bad coin address'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '6000');
  select * into r from extensions.http_get('https://api.dexscreener.com/tokens/v1/solana/' || m);
  if r.status <> 200 then raise exception 'Price unavailable right now, try again'; end if;
  select e into best from jsonb_array_elements(r.content::jsonb) e
    where e->'quoteToken'->>'address' = 'So11111111111111111111111111111111111111112' and (e->>'priceNative') is not null
    order by coalesce((e->'liquidity'->>'usd')::numeric, 0) desc limit 1;
  if best is null then raise exception 'No SOL market for this coin yet'; end if;
  price_sol := (best->>'priceNative')::numeric;
  price_usd := nullif(best->>'priceUsd', '')::numeric;
  symbol := left(best->'baseToken'->>'symbol', 20);
  image := left(best->'info'->>'imageUrl', 500);
  if price_sol is null or price_sol <= 0 then raise exception 'No price for this coin'; end if;
  return next;
end $$;
revoke execute on function public.paper_price(text) from public, anon;

-- buy: amt = SOL to spend. sell: amt = share of your holding (0.25, 0.5, 1)
create or replace function public.paper_trade(m text, side text, amt numeric)
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); acc record; p record; held numeric; tk numeric; s numeric; nb numeric;
begin
  if uid is null then raise exception 'Sign in to paper trade'; end if;
  if side not in ('buy','sell') then raise exception 'Pick buy or sell'; end if;
  if exists (select 1 from public.profiles where id = uid and banned) then raise exception 'Your account is suspended'; end if;
  insert into public.paper_accounts (user_id) values (uid) on conflict do nothing;
  select * into acc from public.paper_accounts where user_id = uid for update;
  if exists (select 1 from public.paper_trades where user_id = uid and created_at > now() - interval '2 seconds') then raise exception 'Slow down a little'; end if;
  if (select count(*) from public.paper_trades where user_id = uid and created_at > now() - interval '24 hours') >= 400 then raise exception 'Daily paper trade limit reached'; end if;
  select * into p from public.paper_price(m);
  held := coalesce((select sum(case when t.side = 'buy' then t.tokens else -t.tokens end) from public.paper_trades t
                    where t.user_id = uid and t.mint = m and t.created_at >= acc.reset_at), 0);
  if side = 'buy' then
    if amt is null or amt < 0.01 then raise exception 'Minimum is 0.01 SOL'; end if;
    if amt > acc.balance then raise exception 'Not enough paper SOL (you have %)', round(acc.balance, 3); end if;
    s := amt; tk := s / p.price_sol; nb := acc.balance - s; held := held + tk;
  else
    if held <= 0 then raise exception 'You don''t hold this coin in paper mode'; end if;
    tk := held * least(greatest(coalesce(amt, 1), 0.01), 1); s := tk * p.price_sol; nb := acc.balance + s; held := held - tk;
  end if;
  update public.paper_accounts set balance = nb where user_id = uid;
  insert into public.paper_trades (user_id, mint, symbol, image, side, sol, tokens, price_sol, price_usd)
    values (uid, m, p.symbol, p.image, side, s, tk, p.price_sol, p.price_usd);
  return json_build_object('side', side, 'sol', s, 'tokens', tk, 'price_sol', p.price_sol, 'price_usd', p.price_usd, 'balance', nb, 'held', held, 'symbol', p.symbol);
end $$;
grant execute on function public.paper_trade(text, text, numeric) to authenticated;

-- one member's paper account + open positions (since their last reset)
create or replace function public.paper_me(uid uuid default null)
returns json language sql stable security definer set search_path = public as $$
  with a as (select * from public.paper_accounts where user_id = coalesce(uid, auth.uid())),
  pos as (
    select t.mint, max(t.symbol) symbol, max(t.image) image,
      sum(case when t.side = 'buy' then t.sol else 0 end) buy_sol, sum(case when t.side = 'buy' then t.tokens else 0 end) buy_tokens,
      sum(case when t.side = 'sell' then t.sol else 0 end) sell_sol, sum(case when t.side = 'sell' then t.tokens else 0 end) sell_tokens,
      min(t.created_at) first_at, max(t.created_at) last_at, count(*) trades
    from public.paper_trades t, a where t.user_id = a.user_id and t.created_at >= a.reset_at group by t.mint)
  select json_build_object(
    'balance', coalesce((select balance from a), 100),
    'reset_at', (select reset_at from a), 'resets', coalesce((select resets from a), 0),
    'positions', coalesce((select json_agg(json_build_object('mint', mint, 'symbol', symbol, 'image', image, 'buy_sol', buy_sol, 'buy_tokens', buy_tokens,
        'sell_sol', sell_sol, 'sell_tokens', sell_tokens, 'held', buy_tokens - sell_tokens, 'first_at', first_at, 'last_at', last_at, 'trades', trades) order by last_at desc) from pos), '[]'::json));
$$;
grant execute on function public.paper_me(uuid) to anon, authenticated;

-- start over with 100 paper SOL (once a day)
create or replace function public.paper_reset() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); acc record;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into acc from public.paper_accounts where user_id = uid;
  if acc is null then insert into public.paper_accounts (user_id) values (uid); return; end if;
  if acc.reset_at > now() - interval '24 hours' and exists (select 1 from public.paper_trades where user_id = uid and created_at >= acc.reset_at)
    then raise exception 'You can reset once a day'; end if;
  update public.paper_accounts set balance = 100, reset_at = now(), resets = resets + 1 where user_id = uid;
end $$;
grant execute on function public.paper_reset() to authenticated;

-- paper leaderboard: realized profit since each member's last reset (average cost)
create or replace function public.paper_board(lim int default 50)
returns table (user_id uuid, pnl numeric, balance numeric, volume numeric, trades bigint, wins bigint, coins bigint)
language sql stable security definer set search_path = public as $$
  with per as (
    select t.user_id, t.mint,
      sum(case when t.side = 'buy' then t.sol else 0 end) bs, sum(case when t.side = 'buy' then t.tokens else 0 end) bt,
      sum(case when t.side = 'sell' then t.sol else 0 end) ss, sum(case when t.side = 'sell' then t.tokens else 0 end) st, count(*) n
    from public.paper_trades t join public.paper_accounts a on a.user_id = t.user_id and t.created_at >= a.reset_at
    group by 1, 2),
  r as (select user_id, mint, bs, ss, n, case when bt > 0 and st > 0 then ss - st * (bs / bt) else 0 end realized from per)
  select r.user_id, round(sum(r.realized), 4), max(a.balance), round(sum(r.bs + r.ss), 3), sum(r.n),
    count(*) filter (where r.realized > 0), count(*) filter (where r.ss > 0)
  from r join public.paper_accounts a on a.user_id = r.user_id
  group by r.user_id having sum(r.ss) > 0
  order by 2 desc limit greatest(1, least(lim, 100));
$$;
grant execute on function public.paper_board(int) to anon, authenticated;

-- live feed: real (verified) trades and paper trades stream to everyone
do $$ begin alter publication supabase_realtime add table public.trades; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.paper_trades; exception when duplicate_object then null; end $$;
