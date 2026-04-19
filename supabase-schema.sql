-- Holocron — Supabase Schema
-- Run this in your Supabase project: SQL Editor → New query → Run
-- Note: if migrating from an older schema, run the migration scripts in
-- docs/superpowers/plans/2026-04-15-phase2-improvements.md (M-01, M-02) instead.

-- Persons
create table if not exists persons (
  id           text primary key,
  name         text not null,
  type         text not null check (type in ('living', 'historical', 'unknown')),
  birth_date   text,
  death_date   text,
  family_tree_ids jsonb not null default '[]',
  story        text not null default '',
  created_at   timestamptz not null,
  updated_at   timestamptz not null
);

-- Relationships
create table if not exists relationships (
  id         text primary key,
  from_id    text not null references persons(id) on delete cascade,
  to_id      text not null references persons(id) on delete cascade,
  type       text not null check (type in ('parent', 'spouse', 'sibling', 'adopted', 'social')),
  start_year integer,
  end_year   integer,
  notes      text not null default '',
  created_at timestamptz not null
);

-- Family Trees
create table if not exists family_trees (
  id             text primary key,
  name           text not null,
  root_person_id text references persons(id),
  created_at     timestamptz not null
);

-- Interactions (Pulse Monitor)
create table if not exists interactions (
  id           text primary key,
  person_id    text not null references persons(id) on delete cascade,
  type         text not null check (type in ('call', 'message', 'meetup', 'other')),
  date         text not null,
  notes        text not null default '',
  created_at   timestamptz not null
);

-- Indexes
create index if not exists persons_name_idx on persons using gin (to_tsvector('english', name));
create index if not exists relationships_from_idx on relationships(from_id);
create index if not exists relationships_to_idx on relationships(to_id);
create index if not exists interactions_person_idx on interactions(person_id);
create index if not exists interactions_date_idx on interactions(date);

-- Row Level Security
alter table persons enable row level security;
alter table relationships enable row level security;
alter table family_trees enable row level security;
alter table interactions enable row level security;

create policy "allow all" on persons for all using (true) with check (true);
create policy "allow all" on relationships for all using (true) with check (true);
create policy "allow all" on family_trees for all using (true) with check (true);
create policy "allow all" on interactions for all using (true) with check (true);
