-- =========================================================
-- FLOW security hardening (Nov 2026 audit). Safe to re-run.
-- =========================================================

-- 1) Nobody but the database owner can wipe a whole table.
revoke truncate on all tables in schema public from anon, authenticated;

-- 2) Global chat: visitors who aren't signed in can't write at all; members only insert/delete (row rules still apply).
revoke insert, update, delete on public.messages from anon;
revoke update on public.messages from authenticated;

-- 3) Profile pictures / banners must be https links (no data:, javascript: or http trackers).
alter table public.profiles drop constraint if exists profiles_avatar_https;
alter table public.profiles add constraint profiles_avatar_https check (avatar_url is null or avatar_url ~ '^https://');
alter table public.profiles drop constraint if exists profiles_banner_https;
alter table public.profiles add constraint profiles_banner_https check (banner_url is null or banner_url ~ '^https://');

-- 4) Functions that only work for signed-in members / staff: not callable by visitors at all.
do $$ declare f record; begin
  for f in
    select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and (p.prosrc ~* 'is_admin\(auth\.uid\(\)\)' or p.prosrc ~* 'auth\.uid\(\)\s+is\s+null\s+then\s+raise'
           or p.prosrc ~* 'staff only' or p.prosrc ~* 'sign in')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- 5) Trigger functions can't be called directly by anyone.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop execute format('revoke execute on function %s from public, anon, authenticated', f.sig); end loop;
end $$;

-- 6) Fixed search_path on the helper functions the checker flagged.
alter function public.week_start(timestamptz) set search_path = public;
alter function public.season_start(timestamptz) set search_path = public;
alter function public.season_rank_name(bigint) set search_path = public;
alter function public.cos_need(text, text) set search_path = public;

-- 7) Trade symbols are plain text only.
create or replace function public.trades_clean() returns trigger
language plpgsql set search_path = public as $$
begin
  new.symbol := nullif(left(regexp_replace(coalesce(new.symbol, ''), '[^A-Za-z0-9$._ -]', '', 'g'), 20), '');
  return new;
end $$;
drop trigger if exists trades_clean on public.trades;
create trigger trades_clean before insert or update of symbol on public.trades for each row execute function public.trades_clean();
revoke execute on function public.trades_clean() from public, anon, authenticated;
