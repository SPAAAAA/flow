-- =========================================================
-- FLOW paper mode: every member starts with $100 of practice money.
-- Prices are read by the database itself (Jupiter, falling back to DEX Screener),
-- so nobody can fake a fill. Safe to re-run.
-- =========================================================
create extension if not exists http with schema extensions;

create table if not exists public.paper_accounts (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  balance    numeric not null default 100 check (balance >= 0),   -- USD
  reset_at   timestamptz not null default now(),
  resets     int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.paper_trades (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  mint       text not null check (mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  symbol     text,
  image      text check (image is null or image ~ '^https://'),
  side       text not null check (side in ('buy','sell')),
  usd        numeric not null check (usd >= 0),
  tokens     numeric not null check (tokens > 0),
  price_usd  numeric not null check (price_usd > 0),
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

-- live USD price + name/picture for a coin, read by the database
create or replace function public.paper_price(m text)
returns table (price_usd numeric, symbol text, image text)
language plpgsql security definer set search_path = public, extensions as $$
declare r record; best jsonb; p numeric;
begin
  if m !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' then raise exception 'Bad coin address'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '5000');
  begin
    select * into r from extensions.http_get('https://lite-api.jup.ag/price/v3?ids=' || m);
    if r.status = 200 then p := nullif(r.content::jsonb -> m ->> 'usdPrice', '')::numeric; end if;
  exception when others then p := null; end;
  begin
    select * into r from extensions.http_get('https://api.dexscreener.com/tokens/v1/solana/' || m);
    if r.status = 200 then
      select e into best from jsonb_array_elements(r.content::jsonb) e
        where e->'baseToken'->>'address' = m and (e->>'priceUsd') is not null
        order by coalesce((e->'liquidity'->>'usd')::numeric, 0) desc limit 1;
    end if;
  exception when others then best := null; end;
  price_usd := coalesce(p, nullif(best->>'priceUsd', '')::numeric);
  if price_usd is null or price_usd <= 0 then raise exception 'No live price for this coin right now, try again'; end if;
  symbol := nullif(left(regexp_replace(coalesce(best->'baseToken'->>'symbol', ''), '[^A-Za-z0-9$._ -]', '', 'g'), 20), '');
  image := case when best->'info'->>'imageUrl' ~ '^https://' then left(best->'info'->>'imageUrl', 500) end;
  return next;
end $$;
revoke execute on function public.paper_price(text) from public, anon, authenticated;

-- buy: usd = dollars to spend. sell: tokens = coins to sell (selling ~everything sells all).
drop function if exists public.paper_trade(text, text, numeric);
create or replace function public.paper_trade(m text, side text, usd numeric default null, tokens numeric default null, sym text default null)
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); acc record; p record; held numeric; tk numeric; s numeric; nb numeric; sy text;
begin
  if uid is null then raise exception 'Sign in to paper trade'; end if;
  if side not in ('buy','sell') then raise exception 'Pick buy or sell'; end if;
  if exists (select 1 from public.profiles where id = uid and banned) then raise exception 'Your account is suspended'; end if;
  insert into public.paper_accounts (user_id) values (uid) on conflict do nothing;
  select * into acc from public.paper_accounts where user_id = uid for update;
  if exists (select 1 from public.paper_trades t where t.user_id = uid and t.created_at > now() - interval '2 seconds') then raise exception 'Slow down a little'; end if;
  if (select count(*) from public.paper_trades t where t.user_id = uid and t.created_at > now() - interval '24 hours') >= 400 then raise exception 'Daily paper trade limit reached'; end if;
  held := coalesce((select sum(case when t.side = 'buy' then t.tokens else -t.tokens end) from public.paper_trades t
                    where t.user_id = uid and t.mint = m and t.created_at >= acc.reset_at), 0);
  if side = 'sell' and held <= 0 then raise exception 'You don''t hold this coin in paper mode'; end if;
  if side = 'buy' then
    if usd is null or usd < 0.1 then raise exception 'Minimum paper buy is $0.10'; end if;
    if usd > acc.balance + 0.000001 then raise exception 'Not enough paper money (you have $%)', round(acc.balance, 2); end if;
  else
    if tokens is null or tokens <= 0 then raise exception 'Enter how much to sell'; end if;
  end if;
  select * into p from public.paper_price(m);
  sy := coalesce(p.symbol, nullif(left(regexp_replace(coalesce(sym, ''), '[^A-Za-z0-9$._ -]', '', 'g'), 20), ''));
  if side = 'buy' then
    s := least(usd, acc.balance); tk := s / p.price_usd; nb := acc.balance - s; held := held + tk;
  else
    tk := case when tokens >= held * 0.999 then held else tokens end;
    s := tk * p.price_usd; nb := acc.balance + s; held := held - tk;
  end if;
  update public.paper_accounts set balance = nb where user_id = uid;
  insert into public.paper_trades (user_id, mint, symbol, image, side, usd, tokens, price_usd)
    values (uid, m, sy, p.image, side, s, tk, p.price_usd);
  return json_build_object('side', side, 'usd', s, 'tokens', tk, 'price_usd', p.price_usd, 'balance', nb, 'held', held, 'symbol', sy);
end $$;
revoke execute on function public.paper_trade(text, text, numeric, numeric, text) from public, anon;
grant execute on function public.paper_trade(text, text, numeric, numeric, text) to authenticated;

-- one member's paper account + positions since their last reset
create or replace function public.paper_me(uid uuid default null)
returns json language sql stable security definer set search_path = public as $$
  with a as (select * from public.paper_accounts where user_id = coalesce(uid, auth.uid())),
  pos as (
    select t.mint, max(t.symbol) symbol, max(t.image) image,
      sum(case when t.side = 'buy' then t.usd else 0 end) buy_usd, sum(case when t.side = 'buy' then t.tokens else 0 end) buy_tokens,
      sum(case when t.side = 'sell' then t.usd else 0 end) sell_usd, sum(case when t.side = 'sell' then t.tokens else 0 end) sell_tokens,
      min(t.created_at) first_at, max(t.created_at) last_at, count(*) trades
    from public.paper_trades t, a where t.user_id = a.user_id and t.created_at >= a.reset_at group by t.mint)
  select json_build_object(
    'balance', coalesce((select balance from a), 100),
    'reset_at', (select reset_at from a), 'resets', coalesce((select resets from a), 0),
    'positions', coalesce((select json_agg(json_build_object('mint', mint, 'symbol', symbol, 'image', image, 'buy_usd', buy_usd, 'buy_tokens', buy_tokens,
        'sell_usd', sell_usd, 'sell_tokens', sell_tokens, 'held', buy_tokens - sell_tokens, 'first_at', first_at, 'last_at', last_at, 'trades', trades) order by last_at desc) from pos), '[]'::json));
$$;
grant execute on function public.paper_me(uuid) to anon, authenticated;

-- start over with $100 (once a day after trading)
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
revoke execute on function public.paper_reset() from public, anon;
grant execute on function public.paper_reset() to authenticated;

-- paper leaderboard: realized USD profit since each member's last reset (average cost)
create or replace function public.paper_board(lim int default 50)
returns table (user_id uuid, pnl numeric, balance numeric, volume numeric, trades bigint, wins bigint, coins bigint)
language sql stable security definer set search_path = public as $$
  with per as (
    select t.user_id, t.mint,
      sum(case when t.side = 'buy' then t.usd else 0 end) bs, sum(case when t.side = 'buy' then t.tokens else 0 end) bt,
      sum(case when t.side = 'sell' then t.usd else 0 end) ss, sum(case when t.side = 'sell' then t.tokens else 0 end) st, count(*) n
    from public.paper_trades t join public.paper_accounts a on a.user_id = t.user_id and t.created_at >= a.reset_at
    group by 1, 2),
  r as (select user_id, mint, bs, ss, n, case when bt > 0 and st > 0 then ss - st * (bs / bt) else 0 end realized from per)
  select r.user_id, round(sum(r.realized), 2), max(a.balance), round(sum(r.bs + r.ss), 2), sum(r.n),
    count(*) filter (where r.realized > 0), count(*) filter (where r.ss > 0)
  from r join public.paper_accounts a on a.user_id = r.user_id
  group by r.user_id having sum(r.ss) > 0
  order by 2 desc limit greatest(1, least(lim, 100));
$$;
grant execute on function public.paper_board(int) to anon, authenticated;
