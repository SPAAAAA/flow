-- =========================================================
-- FLOW plan checkout: one row per checkout. Created and completed ONLY by the
-- plan-pay edge function (service role); members can read their own orders. Safe to re-run.
-- =========================================================
create table if not exists public.plan_orders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  plan       text not null check (plan in ('plus','pro','elite')),
  months     int  not null check (months in (1,3,6,12)),
  usd        numeric not null check (usd > 0),
  sol_usd    numeric not null check (sol_usd > 0),
  lamports   bigint  not null check (lamports > 0),
  pay_to     text not null,
  status     text not null default 'pending' check (status in ('pending','paid')),
  signature  text unique,
  until      timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  paid_at    timestamptz
);
create index if not exists plan_orders_user_idx on public.plan_orders (user_id, created_at desc);

alter table public.plan_orders enable row level security;
revoke all on public.plan_orders from anon, authenticated;
grant select on public.plan_orders to authenticated;
drop policy if exists "own orders" on public.plan_orders;
create policy "own orders" on public.plan_orders for select using (user_id = auth.uid());

-- payments can now create memberships too
alter table public.memberships drop constraint if exists memberships_source_check;
alter table public.memberships add constraint memberships_source_check check (source in ('gift','payment'));
