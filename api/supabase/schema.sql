-- SoccerStarsFC schema. Paste this into the Supabase SQL editor and click Run.

create type player_position as enum ('GK', 'DEF', 'MID', 'FWD');

create table players (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 80),
  position   player_position not null,
  rating     integer not null check (rating between 1 and 99),
  created_at timestamptz not null default now(),
  -- Owner. Null for the seeded presets, which nobody can edit.
  user_id    uuid references auth.users (id) on delete cascade
);

create index players_user_id_idx on players (user_id);

-- RLS: anyone can read the presets; each user can read and write only their own players.
-- See p5-owners-and-rls.sql and p5-private-reads.sql for the reasoning behind each policy.
alter table players enable row level security;

create policy "Read presets and your own players"
  on players for select to anon, authenticated
  using (user_id is null or (select auth.uid()) = user_id);
create policy "Users can add their own players"
  on players for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own players"
  on players for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own players"
  on players for delete to authenticated using ((select auth.uid()) = user_id);

-- Seed data: the preset roster from my React squad builder (Assignment 2).
insert into players (name, position, rating) values
  ('Mateo Silva', 'GK', 82),
  ('Yusuf Demir', 'GK', 76),
  ('Lucas Ferreira', 'DEF', 80),
  ('Kwame Asante', 'DEF', 78),
  ('Tomas Novak', 'DEF', 75),
  ('Diego Ramirez', 'DEF', 83),
  ('Haruto Sato', 'DEF', 77),
  ('Marco Rossi', 'MID', 85),
  ('Owen Brooks', 'MID', 79),
  ('Pierre Dubois', 'MID', 81),
  ('Noah Johansson', 'MID', 74),
  ('Rafael Costa', 'MID', 88),
  ('Kai Williams', 'FWD', 84),
  ('Enzo Martinez', 'FWD', 90),
  ('Ibrahim Toure', 'FWD', 86),
  ('Felix Bergstrom', 'FWD', 73),
  ('Lars Eriksen', 'GK', 79),
  ('Samuel Okafor', 'DEF', 81),
  ('Jonas Weber', 'DEF', 74),
  ('Andre Moreau', 'DEF', 79),
  ('Liam O''Connor', 'DEF', 72),
  ('Hugo Laurent', 'MID', 77),
  ('Yuki Tanaka', 'MID', 80),
  ('Mateus Oliveira', 'MID', 76),
  ('Ali Hassan', 'MID', 73),
  ('Luca Bianchi', 'MID', 82),
  ('Sven Larsen', 'MID', 71),
  ('Omar Diallo', 'FWD', 80),
  ('Leo Fischer', 'FWD', 76),
  ('Javier Torres', 'FWD', 82);
