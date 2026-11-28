-- =========================================================
-- FLOW plans (Plus / Pro / Elite). One row per member; "until" decides if it's active.
-- Only staff (or a verified payment later) can grant a plan. Safe to re-run.
-- =========================================================
create table if not exists public.memberships (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  plan       text not null check (plan in ('plus','pro','elite')),
  until      timestamptz not null,
  granted_by uuid references public.profiles(id) on delete set null,
  source     text not null default 'gift' check (source in ('gift','payment')),
  updated_at timestamptz not null default now()
);
alter table public.memberships enable row level security;
revoke all on public.memberships from anon, authenticated;
grant select on public.memberships to anon, authenticated;
drop policy if exists "memberships readable" on public.memberships;
create policy "memberships readable" on public.memberships for select using (true);

-- staff gift: sets the plan; if the member already has time on the same plan, the months are added on top
create or replace function public.admin_grant_plan(uid uuid, p text, months int)
returns json language plpgsql security definer set search_path = public as $$
declare cur record; base timestamptz;
begin
  if not public.is_admin(auth.uid()) then raise exception 'staff only'; end if;
  if p not in ('plus','pro','elite') then raise exception 'Unknown plan'; end if;
  if months is null or months < 1 or months > 36 then raise exception 'Pick 1 to 36 months'; end if;
  select * into cur from public.memberships where user_id = uid;
  base := case when cur.user_id is not null and cur.plan = p and cur.until > now() then cur.until else now() end;
  insert into public.memberships (user_id, plan, until, granted_by, source, updated_at)
    values (uid, p, base + make_interval(months => months), auth.uid(), 'gift', now())
  on conflict (user_id) do update set plan = excluded.plan, until = excluded.until, granted_by = excluded.granted_by, source = 'gift', updated_at = now();
  return (select row_to_json(m) from public.memberships m where m.user_id = uid);
end $$;
grant execute on function public.admin_grant_plan(uuid, text, int) to authenticated;

create or replace function public.admin_remove_plan(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'staff only'; end if;
  delete from public.memberships where user_id = uid;
end $$;
grant execute on function public.admin_remove_plan(uuid) to authenticated;

-- gifts requested by the founder: Elite for 12 months
insert into public.memberships (user_id, plan, until, source)
select id, 'elite', now() + interval '12 months', 'gift' from public.profiles
where lower(name) in ('bad_ceo', 'bad_traider.nl') or wallet = '5uq7aV8n5LdiKtGjnnzNB9tsdHC8ecftakhb32ATAP3Z'
on conflict (user_id) do update set plan = 'elite', until = now() + interval '12 months', source = 'gift', updated_at = now();

select p.name, p.wallet, m.plan, m.until from public.memberships m join public.profiles p on p.id = m.user_id;
