-- Project 5 follow-up: make managers' players private.
-- Run this once in the Supabase SQL editor (after p5-owners-and-rls.sql).
--
-- Before: anyone could read every player.
-- After:  anyone can read the shared presets (user_id is null);
--         a logged-in user can also read their own players, and nobody else's.
-- Insert, update and delete policies are unchanged (owner only).

drop policy if exists "Anyone can read players" on players;

create policy "Read presets and your own players"
  on players for select
  to anon, authenticated
  using (user_id is null or (select auth.uid()) = user_id);
