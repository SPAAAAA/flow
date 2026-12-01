-- =========================================================
-- FLOW lobbies: small invite-only groups (up to 10) with live chat, shared coins and members' trades.
-- Only the owner invites, by @name; the invited member gets a notification and joins or declines.
-- Only members can read a lobby. Every change goes through the functions below. Safe to re-run.
-- =========================================================
create table if not exists public.lobbies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 32),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.lobby_members (
  lobby_id  uuid not null references public.lobbies(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (lobby_id, user_id)
);
create index if not exists lobby_members_user_idx on public.lobby_members (user_id);
create table if not exists public.lobby_invites (
  id         bigint generated always as identity primary key,
  lobby_id   uuid not null references public.lobbies(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now()
);
create unique index if not exists lobby_invites_one_pending on public.lobby_invites (lobby_id, invitee_id) where status = 'pending';
create table if not exists public.lobby_messages (
  id         bigint generated always as identity primary key,
  lobby_id   uuid not null references public.lobbies(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('text','coin','trade','paper','system')),
  body       text check (body is null or char_length(body) <= 500),
  mint       text check (mint is null or mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  symbol     text,
  side       text check (side is null or side in ('buy','sell')),
  amount     numeric,
  created_at timestamptz not null default now()
);
create index if not exists lobby_messages_lobby_idx on public.lobby_messages (lobby_id, id desc);

-- membership check used by every rule below
create or replace function public.is_lobby_member(l uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lobby_members where lobby_id = l and user_id = uid);
$$;
revoke execute on function public.is_lobby_member(uuid, uuid) from public, anon;
grant execute on function public.is_lobby_member(uuid, uuid) to authenticated;

alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;
alter table public.lobby_invites enable row level security;
alter table public.lobby_messages enable row level security;
revoke all on public.lobbies, public.lobby_members, public.lobby_invites, public.lobby_messages from anon, authenticated;
grant select on public.lobbies, public.lobby_members, public.lobby_invites, public.lobby_messages to authenticated;
drop policy if exists "members read lobby" on public.lobbies;
create policy "members read lobby" on public.lobbies for select using (public.is_lobby_member(lobbies.id, auth.uid()) or exists (select 1 from public.lobby_invites i where i.lobby_id = lobbies.id and i.invitee_id = auth.uid() and i.status = 'pending'));
drop policy if exists "members read members" on public.lobby_members;
create policy "members read members" on public.lobby_members for select using (public.is_lobby_member(lobby_id, auth.uid()));
drop policy if exists "own invites" on public.lobby_invites;
create policy "own invites" on public.lobby_invites for select using (invitee_id = auth.uid() or public.is_lobby_member(lobby_id, auth.uid()));
drop policy if exists "members read messages" on public.lobby_messages;
create policy "members read messages" on public.lobby_messages for select using (public.is_lobby_member(lobby_id, auth.uid()));

do $$ begin alter publication supabase_realtime add table public.lobby_messages; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.lobby_members; exception when duplicate_object then null; end $$;

-- lobby invites show up in the bell
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like','comment','follow','buy','sell','mention','tip','team_call','support','lobby_invite'));

create or replace function public.lobby_create(lobby_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); nm text := btrim(regexp_replace(coalesce(lobby_name, ''), '[<>"''`&\u0000-\u001f]', '', 'g')); lid uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.profiles where id = uid and banned) then raise exception 'Your account is suspended'; end if;
  if char_length(nm) < 1 then raise exception 'Give your lobby a name'; end if;
  if (select count(*) from public.lobbies where owner_id = uid) >= 5 then raise exception 'You can own up to 5 lobbies'; end if;
  insert into public.lobbies (name, owner_id) values (left(nm, 32), uid) returning id into lid;
  insert into public.lobby_members (lobby_id, user_id, role) values (lid, uid, 'owner');
  insert into public.lobby_messages (lobby_id, user_id, kind, body) values (lid, uid, 'system', 'created the lobby');
  return lid;
end $$;

create or replace function public.lobby_invite(l uuid, handle text) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); lb record; who record; h text := lower(btrim(regexp_replace(coalesce(handle, ''), '^@', '')));
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into lb from public.lobbies where id = l;
  if lb is null or lb.owner_id <> uid then raise exception 'Only the lobby owner can invite'; end if;
  if h = '' then raise exception 'Type a @name'; end if;
  -- @names are shown with spaces as underscores ("Bad traider.nl" = @Bad_traider.nl): accept both
  h := regexp_replace(h, '\s+', '_', 'g');
  select id, name into who from public.profiles
    where lower(regexp_replace(btrim(name), '\s+', '_', 'g')) = h and not banned
    order by (lower(name) = lower(handle)) desc, created_at limit 1;
  if who is null then raise exception 'No member called @%', h; end if;
  if who.id = uid then raise exception 'You are already in this lobby'; end if;
  if public.is_lobby_member(l, who.id) then raise exception '@% is already in this lobby', who.name; end if;
  if exists (select 1 from public.lobby_invites where lobby_id = l and invitee_id = who.id and status = 'pending') then raise exception '@% is already invited', who.name; end if;
  if (select count(*) from public.lobby_members where lobby_id = l) + (select count(*) from public.lobby_invites where lobby_id = l and status = 'pending') >= 10 then raise exception 'A lobby can have up to 10 members'; end if;
  if (select count(*) from public.lobby_invites where inviter_id = uid and created_at > now() - interval '1 hour') >= 30 then raise exception 'Too many invites, try again later'; end if;
  insert into public.lobby_invites (lobby_id, inviter_id, invitee_id) values (l, uid, who.id);
  insert into public.notifications (user_id, actor_id, type, mint, symbol) values (who.id, uid, 'lobby_invite', l::text, lb.name);
  return who.name;
end $$;

create or replace function public.lobby_respond(l uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inv record;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into inv from public.lobby_invites where lobby_id = l and invitee_id = uid and status = 'pending' for update;
  if inv is null then raise exception 'This invite is no longer open'; end if;
  if accept then
    if (select count(*) from public.lobby_members where lobby_id = l) >= 10 then raise exception 'This lobby is full'; end if;
    insert into public.lobby_members (lobby_id, user_id) values (l, uid) on conflict do nothing;
    insert into public.lobby_messages (lobby_id, user_id, kind, body) values (l, uid, 'system', 'joined the lobby');
  end if;
  update public.lobby_invites set status = case when accept then 'accepted' else 'declined' end where id = inv.id;
  delete from public.notifications where user_id = uid and type = 'lobby_invite' and mint = l::text;
end $$;

create or replace function public.lobby_leave(l uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.lobbies where id = l and owner_id = uid) then raise exception 'You own this lobby: delete it instead'; end if;
  delete from public.lobby_members where lobby_id = l and user_id = uid;
  insert into public.lobby_messages (lobby_id, user_id, kind, body) values (l, uid, 'system', 'left the lobby');
end $$;

create or replace function public.lobby_kick(l uuid, member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.lobbies where id = l and owner_id = uid) then raise exception 'Only the lobby owner can remove members'; end if;
  if member = uid then raise exception 'You can''t remove yourself'; end if;
  delete from public.lobby_members where lobby_id = l and user_id = member;
  update public.lobby_invites set status = 'declined' where lobby_id = l and invitee_id = member and status = 'pending';
  insert into public.lobby_messages (lobby_id, user_id, kind, body) values (l, member, 'system', 'was removed from the lobby');
end $$;

create or replace function public.lobby_delete(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.lobbies where id = l and owner_id = auth.uid()) then raise exception 'Only the lobby owner can delete it'; end if;
  delete from public.notifications where type = 'lobby_invite' and mint = l::text;
  delete from public.lobbies where id = l;
end $$;

-- chat: text, or a coin shared from its page
create or replace function public.lobby_send(l uuid, k text, msg text default null, m text default null, sym text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not public.is_lobby_member(l, uid) then raise exception 'You are not in this lobby'; end if;
  if exists (select 1 from public.profiles where id = uid and banned) then raise exception 'Your account is suspended'; end if;
  if k not in ('text','coin') then raise exception 'Unknown message'; end if;
  if k = 'text' and char_length(btrim(coalesce(msg, ''))) = 0 then raise exception 'Type a message'; end if;
  if k = 'coin' and (m is null or m !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$') then raise exception 'Unknown coin'; end if;
  if (select count(*) from public.lobby_messages where lobby_id = l and user_id = uid and created_at > now() - interval '10 seconds') >= 6 then raise exception 'Slow down a little'; end if;
  insert into public.lobby_messages (lobby_id, user_id, kind, body, mint, symbol)
  values (l, uid, k, nullif(left(btrim(coalesce(msg, '')), 500), ''), case when k = 'coin' then m end,
          case when k = 'coin' then nullif(left(regexp_replace(coalesce(sym, ''), '[^A-Za-z0-9$._ -]', '', 'g'), 20), '') end);
end $$;

-- members' trades show up in their lobbies: real ones once verified on-chain, paper ones at once
create or replace function public.lobby_trade_feed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'trades' then
    if not new.verified or (tg_op = 'UPDATE' and old.verified) then return new; end if;
    insert into public.lobby_messages (lobby_id, user_id, kind, mint, symbol, side, amount)
      select lobby_id, new.user_id, 'trade', new.mint, new.symbol, new.side, new.sol_amount from public.lobby_members where user_id = new.user_id;
  else
    insert into public.lobby_messages (lobby_id, user_id, kind, mint, symbol, side, amount)
      select lobby_id, new.user_id, 'paper', new.mint, new.symbol, new.side, round(new.usd, 2) from public.lobby_members where user_id = new.user_id;
  end if;
  return new;
end $$;
revoke execute on function public.lobby_trade_feed() from public, anon, authenticated;
drop trigger if exists lobby_trade_feed on public.trades;
create trigger lobby_trade_feed after insert or update of verified on public.trades for each row execute function public.lobby_trade_feed();
drop trigger if exists lobby_paper_feed on public.paper_trades;
create trigger lobby_paper_feed after insert on public.paper_trades for each row execute function public.lobby_trade_feed();

-- the lobby's ranking: each member's paper cash + real trades in the last 7 days
drop function if exists public.lobby_board(uuid);
create or replace function public.lobby_board(l uuid)
returns table (user_id uuid, paper_cash numeric, real_trades bigint, real_sol numeric)
language sql stable security definer set search_path = public as $$
  select m.user_id,
    round(coalesce(a.balance, 100), 2),
    (select count(*) from public.trades t where t.user_id = m.user_id and t.verified and t.created_at > now() - interval '7 days'),
    (select round(coalesce(sum(t.sol_amount), 0), 3) from public.trades t where t.user_id = m.user_id and t.verified and t.created_at > now() - interval '7 days')
  from public.lobby_members m left join public.paper_accounts a on a.user_id = m.user_id
  where m.lobby_id = l and public.is_lobby_member(l, auth.uid());
$$;

do $$ declare f text; begin
  foreach f in array array['lobby_create(text)','lobby_invite(uuid,text)','lobby_respond(uuid,boolean)','lobby_leave(uuid)','lobby_kick(uuid,uuid)','lobby_delete(uuid)','lobby_send(uuid,text,text,text,text)','lobby_board(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
