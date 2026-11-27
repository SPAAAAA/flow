-- =========================================================
-- FLOW support: "Contact staff" tickets, staff replies from the admin panel,
-- staff can close a ticket, the member can then rate it 1-5 stars.
-- Public rating summary for everyone. Run after teams2.sql. Safe to re-run.
-- =========================================================

create table if not exists public.support_tickets (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  subject     text not null check (char_length(btrim(subject)) between 3 and 80),
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  last_msg_at timestamptz not null default now(),
  closed_at   timestamptz,
  closed_by   uuid references public.profiles(id) on delete set null,
  rating      int check (rating between 1 and 5),
  review      text check (review is null or char_length(review) <= 280),
  rated_at    timestamptz
);
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status, last_msg_at desc);

create table if not exists public.support_messages (
  id         bigint generated always as identity primary key,
  ticket_id  bigint not null references public.support_tickets(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  is_staff   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_tickets from anon, authenticated;
revoke all on public.support_messages from anon, authenticated;
grant select on public.support_tickets to authenticated;
grant insert (user_id, subject) on public.support_tickets to authenticated;
grant select on public.support_messages to authenticated;
grant insert (ticket_id, user_id, body) on public.support_messages to authenticated;

drop policy if exists "own tickets or staff" on public.support_tickets;
create policy "own tickets or staff" on public.support_tickets for select
  using (user_id = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists "open own ticket" on public.support_tickets;
create policy "open own ticket" on public.support_tickets for insert
  with check (user_id = auth.uid());

drop policy if exists "ticket messages for owner or staff" on public.support_messages;
create policy "ticket messages for owner or staff" on public.support_messages for select
  using (public.is_admin(auth.uid()) or exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()));
drop policy if exists "write to open ticket" on public.support_messages;
create policy "write to open ticket" on public.support_messages for insert
  with check (user_id = auth.uid() and exists (
    select 1 from public.support_tickets t where t.id = ticket_id and t.status = 'open'
      and (t.user_id = auth.uid() or public.is_admin(auth.uid()))));

-- new ticket: max 1 open ticket per member, 5 per day; banned members can't open one
create or replace function public.support_ticket_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id and banned) then
    raise exception 'Your account is suspended';
  end if;
  if exists (select 1 from public.support_tickets where user_id = new.user_id and status = 'open') then
    raise exception 'You already have an open ticket — staff will reply there';
  end if;
  if (select count(*) from public.support_tickets where user_id = new.user_id and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Too many tickets today, try again tomorrow';
  end if;
  new.subject := btrim(new.subject);
  new.status := 'open'; new.created_at := now(); new.last_msg_at := now();
  new.closed_at := null; new.closed_by := null; new.rating := null; new.review := null; new.rated_at := null;
  return new;
end $$;
drop trigger if exists support_ticket_guard on public.support_tickets;
create trigger support_ticket_guard before insert on public.support_tickets for each row execute function public.support_ticket_guard();

-- messages: staff flag is decided by the server, slow-mode 2s, bumps the ticket
create or replace function public.support_msg_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select user_id into owner from public.support_tickets where id = new.ticket_id;
  new.is_staff := public.is_admin(new.user_id) and new.user_id <> owner;
  if exists (select 1 from public.support_messages where user_id = new.user_id and created_at > now() - interval '2 seconds') then
    raise exception 'Slow down a little';
  end if;
  new.body := btrim(new.body); new.created_at := now();
  return new;
end $$;
drop trigger if exists support_msg_guard on public.support_messages;
create trigger support_msg_guard before insert on public.support_messages for each row execute function public.support_msg_guard();

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like','comment','follow','buy','sell','mention','tip','team_call','support'));

create or replace function public.support_after_msg() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  update public.support_tickets set last_msg_at = now() where id = new.ticket_id returning user_id into owner;
  if new.is_staff then
    insert into public.notifications (user_id, actor_id, type, symbol) values (owner, new.user_id, 'support', 'reply');
  end if;
  return null;
end $$;
drop trigger if exists support_after_msg on public.support_messages;
create trigger support_after_msg after insert on public.support_messages for each row execute function public.support_after_msg();

-- staff closes a ticket (member gets a notification asking for a rating)
create or replace function public.support_close(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if not public.is_admin(auth.uid()) then raise exception 'staff only'; end if;
  update public.support_tickets set status = 'closed', closed_at = now(), closed_by = auth.uid()
    where id = tid and status = 'open' returning user_id into owner;
  if owner is not null then
    insert into public.notifications (user_id, actor_id, type, symbol) values (owner, auth.uid(), 'support', 'closed');
  end if;
end $$;
grant execute on function public.support_close(bigint) to authenticated;

-- staff re-opens a ticket
create or replace function public.support_reopen(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'staff only'; end if;
  update public.support_tickets set status = 'open', closed_at = null, closed_by = null where id = tid;
end $$;
grant execute on function public.support_reopen(bigint) to authenticated;

-- the member rates a closed ticket once
create or replace function public.support_rate(tid bigint, stars int, txt text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if stars is null or stars < 1 or stars > 5 then raise exception 'Pick 1 to 5 stars'; end if;
  update public.support_tickets set rating = stars, review = nullif(left(btrim(coalesce(txt, '')), 280), ''), rated_at = now()
    where id = tid and user_id = auth.uid() and status = 'closed' and rating is null;
  if not found then raise exception 'This ticket can''t be rated'; end if;
end $$;
grant execute on function public.support_rate(bigint, int, text) to authenticated;

-- public rating summary + latest reviews (shown above the support chat)
create or replace function public.support_reviews(lim int default 6) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'avg',    (select round(avg(rating)::numeric, 2) from public.support_tickets where rating is not null),
    'count',  (select count(*) from public.support_tickets where rating is not null),
    'dist',   (select json_build_object('1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2), '3', count(*) filter (where rating = 3), '4', count(*) filter (where rating = 4), '5', count(*) filter (where rating = 5)) from public.support_tickets),
    'recent', coalesce((select json_agg(r) from (
        select t.rating, t.review, t.rated_at, p.name, p.wallet, p.avatar_url
        from public.support_tickets t join public.profiles p on p.id = t.user_id
        where t.rating is not null order by t.rated_at desc limit greatest(1, least(lim, 20))) r), '[]'::json)
  );
$$;
grant execute on function public.support_reviews(int) to anon, authenticated;

do $$ begin alter publication supabase_realtime add table public.support_messages; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.support_tickets; exception when duplicate_object then null; end $$;
