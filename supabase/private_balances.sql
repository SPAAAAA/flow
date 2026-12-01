-- =========================================================
-- FLOW: admins (and the founder) can hide their balances from everyone,
-- not only on their own screen. Members can't switch it on. Safe to re-run.
-- =========================================================
alter table public.profiles add column if not exists hide_bal_public boolean not null default false;
grant update (hide_bal_public) on public.profiles to authenticated;

create or replace function public.private_bal_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.hide_bal_public and not coalesce(old.hide_bal_public, false) and not public.is_admin(new.id) then
    raise exception 'Only admins can hide their balances for everyone';
  end if;
  return new;
end $$;
revoke execute on function public.private_bal_guard() from public, anon, authenticated;
drop trigger if exists private_bal_guard on public.profiles;
create trigger private_bal_guard before update of hide_bal_public on public.profiles
  for each row execute function public.private_bal_guard();
