-- =========================================================
-- FLOW cosmetics now come with plans (Plus / Pro / Elite), not achievements.
-- The database refuses a frame / name colour / banner effect the member's plan doesn't include.
-- Run after plans.sql. Safe to re-run.
-- =========================================================
create or replace function public.plan_rank(uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select case plan when 'plus' then 1 when 'pro' then 2 when 'elite' then 3 end
                   from public.memberships where user_id = uid and until > now()), 0);
$$;

create or replace function public.cos_need(kind text, item text) returns int
language sql immutable as $$
  select case
    when kind = 'frame' and item in ('wave','emerald','sapphire','amethyst') then 2
    when kind = 'frame' and item in ('gold','prism') then 3
    when kind = 'frame' and item = 'founder' then 99
    when kind = 'name'  and item = 'blue' then 1
    when kind = 'name'  and item in ('green','ice','violet') then 2
    when kind = 'name'  and item in ('gold','rainbow') then 3
    when kind = 'fx'    and item = 'sparkle' then 1
    when kind = 'fx'    and item = 'waves' then 2
    when kind = 'fx'    and item in ('aurora','goldrays') then 3
    else 99 end;
$$;

create or replace function public.cos_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r int := public.plan_rank(new.id); staff boolean := public.is_admin(new.id);
begin
  if new.cos_frame is distinct from old.cos_frame and new.cos_frame is not null then
    if new.cos_frame = 'founder' then
      if not staff then raise exception 'The Founder frame is for the founder only'; end if;
    elsif r < public.cos_need('frame', new.cos_frame) then raise exception 'This frame comes with a higher FLOW plan'; end if;
  end if;
  if new.cos_name is distinct from old.cos_name and new.cos_name is not null and r < public.cos_need('name', new.cos_name) then
    raise exception 'This name colour comes with a higher FLOW plan'; end if;
  if new.cos_fx is distinct from old.cos_fx and new.cos_fx is not null and r < public.cos_need('fx', new.cos_fx) then
    raise exception 'This banner effect comes with a higher FLOW plan'; end if;
  return new;
end $$;
drop trigger if exists cos_guard on public.profiles;
create trigger cos_guard before update of cos_frame, cos_name, cos_fx on public.profiles
  for each row execute function public.cos_guard();

-- free looks are gone: clear anything a member's plan doesn't cover (the founder keeps the Founder frame)
alter table public.profiles disable trigger cos_guard;
update public.profiles p set
  cos_frame = case when p.cos_frame = 'founder' and public.is_admin(p.id) then p.cos_frame
                   when p.cos_frame is not null and public.plan_rank(p.id) >= public.cos_need('frame', p.cos_frame) then p.cos_frame end,
  cos_name  = case when p.cos_name is not null and public.plan_rank(p.id) >= public.cos_need('name', p.cos_name) then p.cos_name end,
  cos_fx    = case when p.cos_fx is not null and public.plan_rank(p.id) >= public.cos_need('fx', p.cos_fx) then p.cos_fx end
where p.cos_frame is not null or p.cos_name is not null or p.cos_fx is not null;
alter table public.profiles enable trigger cos_guard;

select name, cos_frame, cos_name, cos_fx, public.plan_rank(id) plan_rank from public.profiles
where cos_frame is not null or cos_name is not null or cos_fx is not null;
