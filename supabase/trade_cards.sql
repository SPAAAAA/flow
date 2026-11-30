-- =========================================================
-- FLOW trade cards: each member can pick the background of their trade cards.
--   null          = a random FLOW background per card
--   preset:1..9   = one of FLOW's backgrounds
--   storage URL   = their own picture or GIF, uploaded to their own folder
-- Safe to re-run.
-- =========================================================
alter table public.profiles add column if not exists card_bg text;
alter table public.profiles drop constraint if exists profiles_card_bg_ok;
alter table public.profiles add constraint profiles_card_bg_ok check (
  card_bg is null
  or card_bg ~ '^preset:[1-9]$'
  or card_bg ~ '^https://jdsgoxjnavuyyvnrwosw\.supabase\.co/storage/v1/object/public/avatars/[0-9a-f-]{36}/cardbg-[0-9]+\.(webp|gif)$'
);
grant update (card_bg) on public.profiles to authenticated;

-- room for GIF backgrounds (pictures are still shrunk in the browser before upload)
update storage.buckets set file_size_limit = 4194304 where id = 'avatars';
