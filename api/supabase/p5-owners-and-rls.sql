  -- Project 5 migration: give every player an owner and add Row Level Security policies (Track A).
  -- Run this once in the Supabase SQL editor on the existing SoccerStarsFC database.
  -- (A fresh database only needs schema.sql, which already includes these changes.)

  -- 1. Owner column. The 30 seeded preset players keep user_id = null: they belong to nobody,
  --    so they are a read-only "scouting pool" that no logged-in user can edit or delete.
  alter table players
    add column user_id uuid references auth.users (id) on delete cascade;

  create index players_user_id_idx on players (user_id);

  -- 2. Policies. RLS was already enabled in Project 4 with no policies (deny everything).
  --    These open exactly what the app needs and nothing more.
  --    (select auth.uid()) is the id inside the caller's JWT; wrapping it in a select lets
  --    Postgres evaluate it once per query instead of once per row.

  -- Reading is public: visitors and logged-in users can see every player.
  create policy "Anyone can read players"
    on players for select
    to anon, authenticated
    using (true);

  -- A logged-in user can only insert rows stamped with their own id.
  create policy "Users can add their own players"
    on players for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

  -- A logged-in user can only update their own rows, and cannot hand a row to someone else.
  create policy "Users can update their own players"
    on players for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

  -- A logged-in user can only delete their own rows.
  create policy "Users can delete their own players"
    on players for delete
    to authenticated
    using ((select auth.uid()) = user_id);

  -- No policy mentions anon for insert/update/delete, so the publishable key alone
  -- (no logged-in user) can never write to this table.
